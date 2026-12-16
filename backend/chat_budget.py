"""Conservative estimates, NOT an OpenRouter-enforced per-request billing cap."""
import math
import os
from decimal import Decimal

from fastapi import HTTPException
from free_models import ModelOption, nonnegative_price


def settings() -> tuple[Decimal, int]:
    try:
        budget = nonnegative_price(os.environ['OPENROUTER_REQUEST_BUDGET_USD'])
        output = int(os.environ['OPENROUTER_MAX_OUTPUT_TOKENS'])
        if budget is None or budget > 1 or not 128 <= output <= 3200:
            raise ValueError('Invalid budget')
        return budget, output
    except (KeyError, ValueError, TypeError):
        raise HTTPException(503, 'The request budget or output limit is not configured correctly.')


IMAGE_TOKEN_ALLOWANCE = 3000  # Conservative per-image estimate; providers bill images differently.


def _content_size(content) -> tuple[int, int]:
    if isinstance(content, str):
        return len(content.encode('utf-8')), 0
    text, images = 0, 0
    for part in content if isinstance(content, list) else []:
        if isinstance(part, dict) and part.get('type') == 'text':
            text += len(str(part.get('text', '')).encode('utf-8'))
        elif isinstance(part, dict) and part.get('type') == 'image_url':
            images += 1
    return text, images


def message_images(messages: list[dict]) -> int:
    return sum(_content_size(message['content'])[1] for message in messages)


def prompt_bound(messages: list[dict]) -> int:
    # UTF-8 bytes plus a safety margin and message framing, not characters / 4.
    sizes = [_content_size(message['content']) for message in messages]
    return (math.ceil(sum(text for text, _ in sizes) * 1.25) + 128 + 32 * len(messages)
            + IMAGE_TOKEN_ALLOWANCE * sum(images for _, images in sizes))


def output_limit(model: ModelOption, configured: int) -> int:
    return min(configured, model.max_completion_tokens or configured)


def estimate(model: ModelOption, prompt_tokens: int, configured: int) -> Decimal:
    return Decimal(model.prompt_price) * prompt_tokens + Decimal(model.completion_price) * output_limit(model, configured)


def provider_limits(model: ModelOption) -> dict:
    return {'sort': 'price', 'allow_fallbacks': False, 'require_parameters': True,
        'max_price': {'prompt': float(Decimal(model.prompt_price) * 1000000),
                      'completion': float(Decimal(model.completion_price) * 1000000), 'request': 0}}


def reported_cost(data: dict) -> Decimal | None:
    usage = data.get('usage')
    return nonnegative_price(usage.get('cost')) if isinstance(usage, dict) else None
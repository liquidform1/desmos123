"""Stateless OpenRouter requests. Full conversation history stays in the browser."""
import os
import re
from time import monotonic
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from free_models import ModelOption, default_model, get_models
from free_fallback import Attempt, MAX_ATTEMPTS, complete_with_fallback
from chat_budget import settings
from publisher_models import publisher_evidence

router = APIRouter(prefix='/api/chat')


IMAGE_DATA_URL = re.compile(r'^data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$')
MAX_IMAGES_PER_MESSAGE = 4
MAX_IMAGE_CHARS = 6_000_000  # About 4.5 MB of image data once decoded.


class Message(BaseModel):
    model_config = ConfigDict(extra='forbid')
    role: Literal['user', 'assistant']
    content: str = Field(default='', max_length=12000)
    images: list[str] = Field(default_factory=list, max_length=MAX_IMAGES_PER_MESSAGE)

    @field_validator('images')
    @classmethod
    def valid_images(cls, values):
        for value in values:
            if len(value) > MAX_IMAGE_CHARS:
                raise ValueError('Each image must be under about 4 MB.')
            if not IMAGE_DATA_URL.match(value):
                raise ValueError('Only PNG, JPEG, WebP or GIF images can be attached.')
        return values

    @model_validator(mode='after')
    def nonblank(self):
        if self.images and self.role != 'user':
            raise ValueError('Only your messages can include images.')
        if not self.content.strip() and not self.images:
            raise ValueError('Write a message first.')
        return self

    def provider_message(self) -> dict:
        if not self.images:
            return {'role': self.role, 'content': self.content}
        parts = [{'type': 'text', 'text': self.content}] if self.content.strip() else []
        parts += [{'type': 'image_url', 'image_url': {'url': url}} for url in self.images]
        return {'role': self.role, 'content': parts}


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    session_id: UUID
    model: str = Field(min_length=1, max_length=200)
    messages: list[Message] = Field(min_length=1, max_length=41)

    @model_validator(mode='after')
    def validate_history(self):
        if self.messages[-1].role != 'user':
            raise ValueError('The last message must be from you.')
        if sum(len(m.content) for m in self.messages) > 48000:
            raise ValueError('This request is too long. Start a new conversation.')
        if sum(len(m.images) for m in self.messages) > MAX_IMAGES_PER_MESSAGE:
            raise ValueError(f'Attach at most {MAX_IMAGES_PER_MESSAGE} images at a time.')
        return self


class ChatReply(BaseModel):
    session_id: str
    requested_model: str
    model: str
    content: str
    used_model: str
    attempts: list[Attempt]
    fallback_used: bool
    is_paid: bool
    estimated_cost_usd: str
    actual_cost_usd: str | None
    budget_usd: str
    next_model: str
    publisher_model_name: str
    publisher_label: str
    publisher_url: str


class ModelList(BaseModel):
    models: list[ModelOption]
    default_model: str
    free_only: bool = False
    unmoderated_only: bool = True
    paid_fallback: bool = True
    max_paid_attempts: int = 1
    estimated_budget_usd: str
    max_output_tokens: int
    max_attempts: int = MAX_ATTEMPTS
    publisher_described_only: bool = True
    eligible_free_models: int
    eligible_paid_models: int
    paid_fallback_available: bool


@router.get('/models', response_model=ModelList)
async def models():
    items = await get_models()
    budget, output = settings()
    free_count = sum(model.is_free for model in items)
    paid_count = len(items) - free_count
    return ModelList(models=items, default_model=default_model(items), estimated_budget_usd=format(budget, 'f'), max_output_tokens=output,
                     eligible_free_models=free_count, eligible_paid_models=paid_count, paid_fallback_available=bool(paid_count and budget > 0))


@router.post('/completions', response_model=ChatReply)
async def complete(body: ChatRequest):
    started = monotonic()
    if publisher_evidence(body.model) is None:
        raise HTTPException(400, 'This model is not publisher-verified as uncensored or unrestricted. Ordinary-model fallback is disabled.')
    available = await get_models(force_refresh=True)
    if not any(m.id == body.model for m in available):
        raise HTTPException(400, 'This verified model is not currently available. Refresh the model list; ordinary-model fallback is disabled.')
    if not os.environ.get('OPENROUTER_API_KEY'):
        raise HTTPException(503, 'The service key has not been configured.')
    system = {'role': 'system', 'content': (
        'You are a helpful assistant in an independent scientific calculator companion. '
        'Be accurate, direct and concise. You are not an official Desmos service. You cannot see other pages '
        'unless their contents are included in this conversation. When the user attaches images, look at them '
        'carefully and refer to what they show.\n\n'
        'Formatting rules (your reply is rendered as GitHub-flavoured Markdown):\n'
        '- Write in short paragraphs separated by a blank line. Use "##" headings, bullet or numbered lists and '
        '**bold** only when they help; do not wrap the whole reply in a code block.\n'
        '- Always put code, commands, file contents and terminal output in fenced code blocks with a language '
        'tag, for example ```python ... ```. Never put code outside a fenced block, and always close every fence.\n'
        '- Use inline code (`like this`) for short names, values and file paths.\n'
        '- Write math with $...$ for inline and $$...$$ on their own lines for display. Do not use \\( \\) or \\[ \\]. '
        'Write money amounts as plain text such as "5 USD" or escape the dollar sign as \\$5.\n'
        '- Use Markdown tables for tabular data. Do not output raw HTML.')}
    result = await complete_with_fallback(os.environ['OPENROUTER_URL'], {
        'Authorization': 'Bearer ' + os.environ['OPENROUTER_API_KEY'],
        'HTTP-Referer': os.environ['APP_ORIGIN'], 'X-Title': 'Scientific Calculator Companion',
        'X-Session-ID': str(body.session_id),
    }, [system] + [m.provider_message() for m in body.messages], body.model, available, started)
    next_model = result['used_model'] if not result['is_paid'] else default_model(available)
    evidence = publisher_evidence(result['used_model'])
    return ChatReply(session_id=str(body.session_id), requested_model=body.model, next_model=next_model,
                     publisher_model_name=evidence['model_name'], publisher_label=evidence['label'], publisher_url=evidence['publisher_url'], **result)
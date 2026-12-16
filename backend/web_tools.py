"""Read-only web helpers for the Code page. Nothing is stored on the server."""
import asyncio
import ipaddress
import socket
from urllib.parse import urljoin, urlsplit

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from style_extract import css_imports, extract_styles, parse_page, readable_text, style_guide_markdown

router = APIRouter(prefix='/api/code')
USER_AGENT = 'Mozilla/5.0 (compatible; CodeStudioReader/1.0)'
MAX_PAGE_BYTES = 3_000_000
MAX_CSS_BYTES = 1_500_000
MAX_STYLESHEETS = 12
MAX_REDIRECTS = 4


class UrlRequest(BaseModel):
    url: str = Field(min_length=4, max_length=2000)


async def _public_host(host: str, port: int) -> None:
    try:
        infos = await asyncio.get_running_loop().getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except socket.gaierror:
        raise HTTPException(400, f'Could not find the site "{host}".')
    for info in infos:
        address = ipaddress.ip_address(info[4][0])
        if not address.is_global or address.is_multicast:
            raise HTTPException(400, 'Only public websites can be read.')


def _normalise(url: str) -> str:
    url = url.strip()
    if '://' not in url:
        url = 'https://' + url
    parts = urlsplit(url)
    if parts.scheme not in ('http', 'https') or not parts.hostname or parts.username or parts.password:
        raise HTTPException(400, 'Enter a full http:// or https:// web address.')
    return url


async def fetch_public(client: httpx.AsyncClient, url: str, max_bytes: int) -> tuple[str, str, str]:
    """Returns (final_url, content_type, text). Every redirect hop is checked."""
    url = _normalise(url)
    for _ in range(MAX_REDIRECTS + 1):
        parts = urlsplit(url)
        await _public_host(parts.hostname, parts.port or (443 if parts.scheme == 'https' else 80))
        async with client.stream('GET', url, headers={'User-Agent': USER_AGENT, 'Accept': 'text/html,text/css,*/*;q=0.8'}) as response:
            if response.status_code in (301, 302, 303, 307, 308) and response.headers.get('location'):
                url = _normalise(urljoin(url, response.headers['location']))
                continue
            if response.status_code >= 400:
                raise HTTPException(502, f'The site answered with HTTP {response.status_code}.')
            chunks, size = [], 0
            async for chunk in response.aiter_bytes():
                size += len(chunk)
                if size > max_bytes:
                    break
                chunks.append(chunk)
            body = b''.join(chunks)
            content_type = response.headers.get('content-type', '').lower()
            return str(response.url), content_type, body.decode(response.encoding or 'utf-8', errors='replace')
    raise HTTPException(502, 'The site redirected too many times.')


def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=httpx.Timeout(12, connect=6), follow_redirects=False)


@router.post('/fetch')
async def read_page(body: UrlRequest):
    async with _client() as client:
        try:
            url, content_type, text = await fetch_public(client, body.url, MAX_PAGE_BYTES)
        except httpx.HTTPError:
            raise HTTPException(502, 'The page could not be downloaded.')
    if 'html' not in content_type and '<html' not in text[:2000].lower():
        return {'url': url, 'title': url, 'description': '', 'text': text[:20000], 'headings': [], 'links': [], 'images': []}
    page = parse_page(text, url)
    return {'url': url, 'title': ' '.join(page.title.split())[:200] or url, 'description': page.description,
            'text': readable_text(page), 'headings': page.headings, 'links': page.links[:40], 'images': page.images[:20]}


@router.post('/styles')
async def copy_styles(body: UrlRequest):
    async with _client() as client:
        try:
            url, _, html = await fetch_public(client, body.url, MAX_PAGE_BYTES)
        except httpx.HTTPError:
            raise HTTPException(502, 'The page could not be downloaded.')
        page = parse_page(html, url)
        css_sources, seen = list(page.inline_css), set()
        queue = list(dict.fromkeys(page.stylesheets))

        async def load(sheet):
            try:
                return sheet, (await fetch_public(client, sheet, MAX_CSS_BYTES))[2]
            except (HTTPException, httpx.HTTPError):
                return sheet, ''

        while queue and len(seen) < MAX_STYLESHEETS:
            batch = [s for s in queue[:MAX_STYLESHEETS - len(seen)] if s not in seen]
            queue = queue[len(batch):]
            seen.update(batch)
            for sheet, css in await asyncio.gather(*(load(s) for s in batch)):
                if css:
                    css_sources.append(css)
                    queue += [i for i in css_imports(css, sheet) if i not in seen]
        for css in page.inline_css:
            queue = [i for i in css_imports(css, url) if i not in seen][:4]
            for sheet, extra in await asyncio.gather(*(load(s) for s in queue)):
                seen.add(sheet)
                if extra:
                    css_sources.append(extra)
    styles = extract_styles(css_sources, page.style_attrs[:400])
    css_bytes = sum(len(c) for c in css_sources)
    if not css_bytes and not page.style_attrs:
        raise HTTPException(422, 'No CSS could be read from that page. It may build its styles with JavaScript.')
    return {'url': url, 'title': ' '.join(page.title.split())[:200] or url, 'styles': styles, 'font_links': page.font_links[:4],
            'stylesheets_read': len([s for s in seen]), 'css_bytes': css_bytes,
            'guide': style_guide_markdown(url, page, styles, css_bytes)}

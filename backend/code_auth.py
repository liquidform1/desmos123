"""Admin sign-in for the Code page. Credentials are checked here, never in the browser bundle.

Set CODE_ADMIN_USERNAME / CODE_ADMIN_PASSWORD to change them, and CODE_SESSION_SECRET to keep
sessions valid across server restarts.
"""
import hashlib
import hmac
import os
import secrets
import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field

router = APIRouter(prefix='/api/code')
SESSION_SECONDS = 12 * 3600
MAX_FAILURES = 10
FAILURE_WINDOW = 5 * 60
_SECRET = (os.environ.get('CODE_SESSION_SECRET') or secrets.token_hex(32)).encode()
_failures: dict[str, deque] = defaultdict(deque)


def _credentials() -> tuple[str, str]:
    return os.environ.get('CODE_ADMIN_USERNAME', 'admin'), os.environ.get('CODE_ADMIN_PASSWORD', '18261826')


def _sign(payload: str) -> str:
    return hmac.new(_SECRET, payload.encode(), hashlib.sha256).hexdigest()


def issue_session() -> tuple[str, int]:
    expires = int(time.time()) + SESSION_SECONDS
    payload = f'{expires}.{secrets.token_hex(8)}'
    return f'{payload}.{_sign(payload)}', expires


def session_valid(token: str | None) -> bool:
    if not token or token.count('.') != 2:
        return False
    expires, nonce, signature = token.split('.')
    if not hmac.compare_digest(signature, _sign(f'{expires}.{nonce}')):
        return False
    try:
        return int(expires) > time.time()
    except ValueError:
        return False


def require_code_session(x_code_session: str | None = Header(default=None)) -> None:
    if not session_valid(x_code_session):
        raise HTTPException(401, 'Admin sign-in required for the Code page.')


def _client(request: Request) -> str:
    forwarded = request.headers.get('x-forwarded-for', '')
    return (forwarded.split(',')[0].strip() if forwarded else '') or (request.client.host if request.client else 'unknown')


class Login(BaseModel):
    username: str = Field(max_length=200)
    password: str = Field(max_length=200)


@router.post('/login')
async def login(body: Login, request: Request):
    client, now = _client(request), time.time()
    recent = _failures[client]
    while recent and recent[0] < now - FAILURE_WINDOW:
        recent.popleft()
    if len(recent) >= MAX_FAILURES:
        raise HTTPException(429, 'Too many wrong attempts. Wait a few minutes and try again.')
    username, password = _credentials()
    ok = hmac.compare_digest(body.username.strip().encode(), username.encode()) & hmac.compare_digest(body.password.encode(), password.encode())
    if not ok:
        recent.append(now)
        raise HTTPException(401, 'Incorrect username or password.')
    recent.clear()
    token, expires = issue_session()
    return {'token': token, 'expires_at': expires}


@router.get('/session', dependencies=[Depends(require_code_session)])
async def session():
    return {'ok': True}

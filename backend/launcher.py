"""Public launcher destination. This is navigation, not Google authentication."""
import os
from urllib.parse import urlsplit

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix='/api/launcher')


class LauncherConfig(BaseModel):
    exit_url: str


@router.get('', response_model=LauncherConfig)
async def launcher_config():
    try:
        value = os.environ['LAUNCHER_EXIT_URL']
        parsed = urlsplit(value)
        if (parsed.scheme != 'https' or parsed.hostname != 'classroom.google.com'
                or parsed.username or parsed.password or parsed.port not in (None, 443)):
            raise ValueError('Invalid destination')
        return LauncherConfig(exit_url=value)
    except (KeyError, ValueError):
        raise HTTPException(503, 'The Classroom destination is not configured correctly. Check LAUNCHER_EXIT_URL.')
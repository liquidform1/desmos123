"""Iteration 14: public launcher/config contract checks against preview URL."""

import os

import requests
from dotenv import load_dotenv


load_dotenv('/app/frontend/.env')
BASE_URL = os.environ['REACT_APP_BACKEND_URL'].rstrip('/')


def test_public_launcher_returns_classroom_https_url():
    """Launcher config endpoint should return configured Classroom destination only."""
    response = requests.get(f"{BASE_URL}/api/launcher", timeout=20)
    assert response.status_code == 200
    data = response.json()
    assert data['exit_url'] == 'https://classroom.google.com/'


def test_public_launcher_ignores_query_override_attempt():
    """Query params must not override server-side destination."""
    response = requests.get(f"{BASE_URL}/api/launcher?exit_url=https://foreign.example/", timeout=20)
    assert response.status_code == 200
    data = response.json()
    assert data['exit_url'] == 'https://classroom.google.com/'


def test_public_health_contract():
    """Health should remain database-independent and report expected shape."""
    response = requests.get(f"{BASE_URL}/api/health", timeout=20)
    assert response.status_code == 200
    data = response.json()
    assert data['status'] == 'ok'
    assert data['database_required'] is False


def test_retired_status_route_keeps_410_behavior():
    """Retired status API should preserve 410 behavior."""
    response = requests.get(f"{BASE_URL}/api/status", timeout=20)
    assert response.status_code == 410
    data = response.json()
    assert 'retired' in data['detail'].lower()

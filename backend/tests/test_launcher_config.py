import sys
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from launcher import router


@pytest.fixture
def client():
    app = FastAPI()
    app.include_router(router)
    with TestClient(app) as connection:
        yield connection


def test_classroom_destination_is_server_configured(client, monkeypatch):
    monkeypatch.setenv('LAUNCHER_EXIT_URL', 'https://classroom.google.com/')
    response = client.get('/api/launcher?exit_url=https://foreign.example/')
    assert response.status_code == 200
    assert response.json() == {'exit_url': 'https://classroom.google.com/'}


@pytest.mark.parametrize('value', ['', 'javascript:alert(1)', 'http://classroom.google.com/',
    'https://classroom.google.com.foreign.example/', 'https://user:password@classroom.google.com/',
    'https://classroom.google.com:8443/'])
def test_unsafe_destination_is_rejected(client, monkeypatch, value):
    monkeypatch.setenv('LAUNCHER_EXIT_URL', value)
    response = client.get('/api/launcher')
    assert response.status_code == 503
    assert 'password' not in response.text


def test_missing_setting_fails_clearly(client, monkeypatch):
    monkeypatch.delenv('LAUNCHER_EXIT_URL', raising=False)
    assert client.get('/api/launcher').status_code == 503
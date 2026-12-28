"""Unit tests for coachless_desktop."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from coachless_desktop.api import app
from coachless_desktop.lcu import parse_lockfile_content


def test_parse_lockfile_content() -> None:
    creds = parse_lockfile_content("LeagueClient:12345:54321:secretpass:https")
    assert creds.process_name == "LeagueClient"
    assert creds.pid == 12345
    assert creds.port == 54321
    assert creds.base_url == "https://127.0.0.1:54321"
    assert creds.auth_header.startswith("Basic ")


def test_parse_lockfile_invalid() -> None:
    with pytest.raises(ValueError, match="Unexpected lockfile format"):
        parse_lockfile_content("invalid:lockfile")


def test_index_serves_html() -> None:
    client = TestClient(app)
    resp = client.get("/")
    assert resp.status_code == 200
    assert "Coachless Desktop" in resp.text


def test_lcu_status_when_league_closed(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("coachless_desktop.lcu.find_lcu_credentials", lambda: None)
    client = TestClient(app)
    resp = client.get("/api/lcu/status")
    assert resp.status_code == 200
    data = resp.json()
    assert data["connected"] is False
    assert data["inChampSelect"] is False

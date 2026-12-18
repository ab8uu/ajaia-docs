"""Password strength rules on sign-up and password change."""

import pytest

from app.passwords import password_problem


def _register(client, password):
    return client.post(
        "/api/auth/register", json={"name": "Dana Lee", "email": "dana@example.com", "password": password}
    )


@pytest.mark.parametrize(
    ("password", "ok"),
    [
        ("short1A", False),
        ("password123", False),
        ("aaaaaaaaaaaa", False),
        ("alllowercase", True),  # 12+ characters is enough length on its own
        ("lowercase1", False),  # under 12 needs three kinds of character
        ("Lowercase1", True),
        ("Dana-2024-x", False),  # contains the name
        (" Spaced-pass1", False),
    ],
)
def test_password_strength(password, ok):
    assert (password_problem(password, "Dana Lee", "dana@example.com") is None) is ok


def test_weak_password_rejected_with_reason(client):
    response = _register(client, "password123")
    assert response.status_code == 422
    assert "common" in response.text

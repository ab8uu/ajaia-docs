"""Password hashing and signed session tokens, using only the standard library.

Tokens are `<user_id>.<expires_at>.<hmac>`: small, stateless, and tamper-evident.
This is deliberately lightweight auth for a demo with seeded accounts, not a
replacement for an identity provider.
"""

import base64
import hashlib
import hmac
import secrets
import time

from app.config import SECRET_KEY, TOKEN_TTL_SECONDS

_PBKDF2_ITERATIONS = 200_000


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, _PBKDF2_ITERATIONS)
    return f"{base64.b64encode(salt).decode()}${base64.b64encode(digest).decode()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_b64, digest_b64 = stored.split("$", 1)
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(digest_b64)
    except ValueError:
        return False
    actual = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, _PBKDF2_ITERATIONS)
    return hmac.compare_digest(actual, expected)


def _sign(payload: str) -> str:
    return hmac.new(SECRET_KEY.encode(), payload.encode(), hashlib.sha256).hexdigest()


def create_token(user_id: int, now: float | None = None) -> str:
    expires_at = int((now or time.time()) + TOKEN_TTL_SECONDS)
    payload = f"{user_id}.{expires_at}"
    return f"{payload}.{_sign(payload)}"


def read_token(token: str, now: float | None = None) -> int | None:
    """Return the user id for a valid, unexpired token, otherwise None."""
    try:
        user_id_str, expires_str, signature = token.split(".")
        payload = f"{user_id_str}.{expires_str}"
        if not hmac.compare_digest(signature, _sign(payload)):
            return None
        if int(expires_str) < (now or time.time()):
            return None
        return int(user_id_str)
    except ValueError:
        return None

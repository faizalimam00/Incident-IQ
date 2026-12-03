"""Password hashing (Argon2id), JWT access tokens, and opaque token helpers."""
from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

from .config import settings

# --- Argon2id --------------------------------------------------------------

_hasher = PasswordHasher(
    time_cost=settings.argon2_time_cost,
    memory_cost=settings.argon2_memory_cost_kib,
    parallelism=settings.argon2_parallelism,
)


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str) -> tuple[bool, bool]:
    """Return (is_valid, needs_rehash). needs_rehash is True when params changed."""
    try:
        _hasher.verify(password_hash, password)
    except (VerifyMismatchError, InvalidHashError):
        return False, False
    return True, _hasher.check_needs_rehash(password_hash)


# --- JWT access tokens -----------------------------------------------------

def create_access_token(
    *,
    user_id: str | uuid.UUID,
    org_id: str | uuid.UUID | None,
    session_id: str | uuid.UUID | None,
    roles: list[str] | None = None,
    expires_delta: timedelta | None = None,
) -> str:
    now = datetime.now(timezone.utc)
    exp = now + (expires_delta or timedelta(minutes=settings.access_token_ttl_min))
    payload = {
        "sub": str(user_id),
        "org": str(org_id) if org_id else None,
        "sid": str(session_id) if session_id else None,
        "roles": roles or [],
        "typ": "access",
        "iat": now,
        "exp": exp,
        "jti": secrets.token_urlsafe(16),
    }
    return jwt.encode(payload, settings.secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict:
    """Decode & validate an access token. Raises jwt.PyJWTError on failure."""
    payload = jwt.decode(token, settings.secret_key, algorithms=[settings.jwt_algorithm])
    if payload.get("typ") != "access":
        raise jwt.InvalidTokenError("Not an access token")
    return payload


# --- Opaque tokens (refresh / verify / reset / invite) ---------------------

def generate_opaque_token() -> tuple[str, str]:
    """Return (raw_token, sha256_hash). Store only the hash; hand out the raw once."""
    raw = secrets.token_urlsafe(48)
    return raw, hash_token(raw)


def hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def new_uuid() -> uuid.UUID:
    return uuid.uuid4()

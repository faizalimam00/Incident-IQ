"""
Test fixtures.

Every test runs against a real PostgreSQL database created from the Alembic
migrations, not from `Base.metadata.create_all`. That distinction matters: the
point of these tests is to prove the migrations produce a schema the live code
works against, and `create_all` would quietly paper over a migration that is
wrong.

The test database is separate from the development one and is dropped and
recreated per session, so a failed run never leaves state behind.
"""
from __future__ import annotations

import os
import sys
import uuid
from pathlib import Path

import pytest
from alembic import command
from fastapi.testclient import TestClient
from alembic.config import Config
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))

from app.platform.core.config import settings  # noqa: E402

TEST_DB_NAME = "incidentiq_test"


def _admin_url() -> str:
    """Connection URL for the `postgres` maintenance database."""
    base = settings.database_url.rsplit("/", 1)[0]
    return f"{base}/postgres"


def _test_url() -> str:
    base = settings.database_url.rsplit("/", 1)[0]
    return f"{base}/{TEST_DB_NAME}"


@pytest.fixture(scope="session")
def database_url() -> str:
    """Create a fresh test database, migrate it to head, drop it afterwards."""
    admin = create_engine(_admin_url(), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text(f'DROP DATABASE IF EXISTS "{TEST_DB_NAME}" WITH (FORCE)'))
        conn.execute(text(f'CREATE DATABASE "{TEST_DB_NAME}"'))
    admin.dispose()

    url = _test_url()

    # Alembic reads the URL from settings, so override the env var the settings
    # object was built from and rebuild it for the duration of the run.
    previous = os.environ.get("DATABASE_URL")
    os.environ["DATABASE_URL"] = url
    settings.database_url = url

    cfg = Config(str(BACKEND_ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_ROOT / "alembic"))
    cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(cfg, "head")

    yield url

    if previous is None:
        os.environ.pop("DATABASE_URL", None)
    else:
        os.environ["DATABASE_URL"] = previous

    admin = create_engine(_admin_url(), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text(f'DROP DATABASE IF EXISTS "{TEST_DB_NAME}" WITH (FORCE)'))
    admin.dispose()


@pytest.fixture()
def db_session(database_url):
    """A session wrapped in a transaction that is rolled back after each test."""
    engine = create_engine(database_url)
    connection = engine.connect()
    transaction = connection.begin()
    session = sessionmaker(bind=connection, autocommit=False, autoflush=False)()

    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()
        engine.dispose()


@pytest.fixture()
def client(db_session, monkeypatch):
    """
    The app wired to the transactional test session, with Twilio stubbed.

    Twilio is stubbed because the assertion is about *our* contract, not
    theirs: a real call would make the suite slow, flaky and expensive without
    testing anything we control. `placed_calls` is exposed on the client so a
    test can assert who would have been rung.
    """
    from app.database import get_db
    from app.main import app
    from app.services import twilio_client

    placed_calls: list[dict] = []

    def _fake_make_call(to_number, from_number, webhook_url, status_callback_url, timeout=30):
        placed_calls.append(
            {
                "to": to_number,
                "from": from_number,
                "webhook_url": webhook_url,
                "status_callback_url": status_callback_url,
                "timeout": timeout,
            }
        )
        return f"CA{uuid.uuid4().hex[:30]}"

    monkeypatch.setattr(twilio_client, "make_call", _fake_make_call)

    app.dependency_overrides[get_db] = lambda: db_session
    test_client = TestClient(app)
    test_client.placed_calls = placed_calls
    yield test_client
    app.dependency_overrides.clear()

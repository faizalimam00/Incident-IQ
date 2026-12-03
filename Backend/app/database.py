"""
Synchronous database session for the incident domain.

This is the engine the live alerting path runs on: the Grafana webhook
(`POST /api/incidents`), the Twilio voice/status callbacks, and the console CRUD
routers all resolve their session from `get_db` here. Its behaviour is
deliberately unchanged from the SQLite era — same `Base`, same `SessionLocal`,
same `get_db` contract — so no router or service needed editing when the
underlying database moved to PostgreSQL.

Two things are worth understanding:

1.  **Shared MetaData.** This `Base` reuses the platform stack's MetaData
    (`app.platform.db.base.Base.metadata`) rather than creating its own. One
    MetaData means Alembic sees every table in a single autogenerate pass,
    cross-stack foreign keys (`incidents.cluster_id → clusters.id`) resolve
    normally even though the two stacks declare their models differently, and a
    duplicate table name across the two stacks fails loudly at import instead of
    silently diverging.

2.  **No `create_all`.** Schema is owned by Alembic. `create_all` was removed
    from `main.py` when the domain moved to PostgreSQL; re-adding it would let a
    process boot into a schema that no migration describes.
"""
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from app.platform.core.config import settings
from app.platform.db.base import Base as PlatformBase

# psycopg3 serves both the sync and async SQLAlchemy dialects, so the single
# DATABASE_URL in .env drives this engine and the async platform engine alike.
SQLALCHEMY_DATABASE_URL = settings.database_url

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    pool_pre_ping=True,
    pool_size=settings.db_pool_size,
    max_overflow=settings.db_max_overflow,
    echo=settings.db_echo,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base(metadata=PlatformBase.metadata)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

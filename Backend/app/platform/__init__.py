"""
IncidentIQ platform package — multi-tenant auth, organizations, RBAC.

Built alongside the existing single-tenant incident app (which remains on SQLite).
This package is self-contained: its own PostgreSQL engine, models, and Alembic
history. See docs/architecture/auth-multitenancy.md for the full design.
"""

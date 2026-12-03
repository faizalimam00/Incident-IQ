"""
Import all models so Base.metadata is fully populated (for Alembic).

`app.models` (the incident domain: policies, incidents, call logs, contacts) is
imported here too. It declares its tables against this same MetaData, so
importing it is what lets Alembic see the whole schema in one pass and lets
`incidents.cluster_id` resolve its foreign key to `clusters.id` across the two
model styles.
"""
from .cluster import Cluster, ClusterStatus, UserCluster
from .governance import (
    AccessRequest,
    AccessRequestStatus,
    AuditLog,
    OtpCode,
    OtpPurpose,
)
from .organization import Organization
from .user import User, UserRole, UserStatus

# Registers legacy_users, contacts, escalation_policies, incidents, call_logs.
# Imported last: it depends on `clusters` already being present in the MetaData.
from app import models as incident_domain  # noqa: E402,F401

__all__ = [
    "Organization",
    "User",
    "UserRole",
    "UserStatus",
    "Cluster",
    "ClusterStatus",
    "UserCluster",
    "AccessRequest",
    "AccessRequestStatus",
    "OtpCode",
    "OtpPurpose",
    "AuditLog",
]

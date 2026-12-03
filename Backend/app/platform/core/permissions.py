"""
The permission matrix — single source of truth for RBAC.

Nothing enforces this yet. Phase 3 adds `require_permission(...)` middleware
that reads from here; it lives in the tree now so the matrix is reviewable as
data before any behaviour depends on it.

The rule this file exists to enforce: authorization decisions are made by
looking up a row in `ROLE_PERMISSIONS`, never by an `if role == "..."` branch in
a route handler. Scattered role checks are how a role gains an ability nobody
intended and nobody notices.
"""
from __future__ import annotations

from ..models.user import UserRole

# --- Permission catalogue ----------------------------------------------------
# Named `resource:action`. Add to this list before adding to the matrix, so a
# typo in a role's permission set is caught by `validate_matrix()` at import.

CLUSTER_READ = "cluster:read"
CLUSTER_CREATE = "cluster:create"
CLUSTER_EDIT = "cluster:edit"
CLUSTER_DISABLE = "cluster:disable"
CLUSTER_ROTATE_TOKEN = "cluster:rotate_token"
CLUSTER_ALIGN_USER = "cluster:align_user"

USER_CREATE = "user:create"
USER_READ = "user:read"
ACCESS_REQUEST_REVIEW = "access_request:review"

INCIDENTS_READ = "incidents:read"
INCIDENTS_ACK = "incidents:acknowledge"
INCIDENTS_RESOLVE = "incidents:resolve"
INCIDENTS_SILENCE = "incidents:silence"
INCIDENTS_READ_ALL = "incidents:read:all"

AUDIT_READ = "audit:read"

ALL_PERMISSIONS: frozenset[str] = frozenset(
    {
        CLUSTER_READ,
        CLUSTER_CREATE,
        CLUSTER_EDIT,
        CLUSTER_DISABLE,
        CLUSTER_ROTATE_TOKEN,
        CLUSTER_ALIGN_USER,
        USER_CREATE,
        USER_READ,
        ACCESS_REQUEST_REVIEW,
        INCIDENTS_READ,
        INCIDENTS_ACK,
        INCIDENTS_RESOLVE,
        INCIDENTS_SILENCE,
        INCIDENTS_READ_ALL,
        AUDIT_READ,
    }
)


# --- Role → permission matrix ------------------------------------------------
#
#                        SA PSM TPM PSE SRE DVO DEV TOPS
#  cluster:read           Y   Y   Y   Y   Y   Y   Y   Y
#  cluster:create         Y   Y   Y   -   -   -   -   -
#  cluster:edit           Y   Y   Y   -   -   -   -   -
#  cluster:rotate_token   Y   Y   Y   -   -   -   -   -
#  cluster:disable        Y   Y   -   -   -   -   -   -
#  cluster:align_user     Y   Y   Y   -   -   -   -   -
#  user:create            Y   -   -   -   -   -   -   -
#  access_request:review  Y   -   -   -   -   -   -   -
#  incidents:read         Y   Y   Y   Y   Y   Y   Y   Y
#  incidents:acknowledge  Y   Y   Y   Y   Y   Y   -   -
#  incidents:resolve      Y   Y   Y   Y   Y   Y   -   -
#  incidents:read:all     Y   -   -   -   -   -   -   -
#
# PSM is the "Manager" role.
#
# The load-bearing distinction in this matrix is `cluster:align_user` versus
# `user:create`. PSM and TPM can compose their own team by aligning people who
# already have accounts; only SUPERADMIN can bring a new identity into
# existence, whether directly or by approving a request. Blurring those two
# would make cluster management a privilege-escalation path.
#
# `cluster:disable` is withheld from TPM because disabling stops alerting for a
# whole team — a blast radius wider than editing one rotation.

ROLE_PERMISSIONS: dict[UserRole, frozenset[str]] = {
    UserRole.SUPERADMIN: frozenset(ALL_PERMISSIONS),
    UserRole.PSM: frozenset(
        {
            CLUSTER_READ,
            CLUSTER_CREATE,
            CLUSTER_EDIT,
            CLUSTER_DISABLE,
            CLUSTER_ROTATE_TOKEN,
            CLUSTER_ALIGN_USER,
            USER_READ,
            INCIDENTS_READ,
            INCIDENTS_ACK,
            INCIDENTS_RESOLVE,
            INCIDENTS_SILENCE,
            AUDIT_READ,
        }
    ),
    UserRole.TPM: frozenset(
        {
            CLUSTER_READ,
            CLUSTER_CREATE,
            CLUSTER_EDIT,
            CLUSTER_ROTATE_TOKEN,
            CLUSTER_ALIGN_USER,
            USER_READ,
            INCIDENTS_READ,
            INCIDENTS_ACK,
            INCIDENTS_RESOLVE,
        }
    ),
    UserRole.PSE: frozenset(
        {CLUSTER_READ, INCIDENTS_READ, INCIDENTS_ACK, INCIDENTS_RESOLVE, INCIDENTS_SILENCE}
    ),
    UserRole.SRE: frozenset(
        {CLUSTER_READ, INCIDENTS_READ, INCIDENTS_ACK, INCIDENTS_RESOLVE, INCIDENTS_SILENCE}
    ),
    UserRole.DEVOPS: frozenset(
        {CLUSTER_READ, INCIDENTS_READ, INCIDENTS_ACK, INCIDENTS_RESOLVE, INCIDENTS_SILENCE}
    ),
    UserRole.DEV: frozenset({CLUSTER_READ, INCIDENTS_READ}),
    UserRole.TOPS: frozenset({CLUSTER_READ, INCIDENTS_READ}),
}


# Roles that may be attached to more than one cluster. Everyone else is pinned
# to a single cluster, which keeps their incident list to the rotation they are
# actually on.
MULTI_CLUSTER_ROLES: frozenset[UserRole] = frozenset(
    {UserRole.SUPERADMIN, UserRole.SRE, UserRole.DEVOPS, UserRole.TOPS}
)

# Only a superadmin may grant SUPERADMIN. Kept as data so the guardrail is
# visible here rather than buried in the admin service.
ROLE_GRANT_RESTRICTED: frozenset[UserRole] = frozenset({UserRole.SUPERADMIN})


def permissions_for(role: UserRole | str | None) -> frozenset[str]:
    """Effective permissions for a role. An unassigned role grants nothing."""
    if role is None:
        return frozenset()
    if isinstance(role, str):
        try:
            role = UserRole(role)
        except ValueError:
            return frozenset()
    return ROLE_PERMISSIONS.get(role, frozenset())


def has_permission(role: UserRole | str | None, permission: str) -> bool:
    return permission in permissions_for(role)


def sees_all_clusters(role: UserRole | str | None) -> bool:
    """True when the caller's queries must NOT be filtered by cluster."""
    return has_permission(role, INCIDENTS_READ_ALL)


def allows_multi_cluster(role: UserRole | str | None) -> bool:
    if isinstance(role, str):
        try:
            role = UserRole(role)
        except ValueError:
            return False
    return role in MULTI_CLUSTER_ROLES


def validate_matrix() -> None:
    """
    Fail loudly on a malformed matrix.

    Called at import: a role missing from the matrix, or a permission string
    that is not in the catalogue, would otherwise show up as a mysterious 403
    in production rather than an error at boot.
    """
    missing = set(UserRole) - set(ROLE_PERMISSIONS)
    if missing:
        raise RuntimeError(
            f"Roles absent from ROLE_PERMISSIONS: {sorted(r.value for r in missing)}"
        )
    for role, perms in ROLE_PERMISSIONS.items():
        unknown = perms - ALL_PERMISSIONS
        if unknown:
            raise RuntimeError(
                f"Role {role.value} references unknown permissions: {sorted(unknown)}"
            )
    # Creating identities and reviewing requests must never leak beyond
    # SUPERADMIN; this is the invariant the whole provisioning model rests on.
    for guarded in (USER_CREATE, ACCESS_REQUEST_REVIEW):
        holders = {r for r, p in ROLE_PERMISSIONS.items() if guarded in p}
        if holders != {UserRole.SUPERADMIN}:
            raise RuntimeError(
                f"{guarded} must be SUPERADMIN-only, found: "
                f"{sorted(r.value for r in holders)}"
            )


validate_matrix()

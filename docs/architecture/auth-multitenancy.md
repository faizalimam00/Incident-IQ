# IncidentIQ — Authentication & Multi-Tenant SaaS Architecture

> **Status:** Design (architecture-first). No application code is written yet.
> **Scope:** Auth, sessions/devices, RBAC, multi-tenant organizations, invitations,
> audit logging, API keys, security policies, and the premium auth frontend.
> **Stack:** FastAPI · SQLAlchemy 2.0 (typed) · PostgreSQL · Alembic · Pydantic v2 ·
> JWT + rotating refresh tokens · Argon2 · SMTP · Gunicorn/Uvicorn + Nginx.
> **Explicitly excluded:** Docker, Redis, Celery, Kubernetes, microservices, external IdPs.

---

## 0. Grounding & honest notes

The current backend is a **single-tenant SQLite** app (`User` = superadmin/user, plus
`Contact`, `EscalationPolicy`, `Incident`, `CallLog`) with a simple JWT login and a
per-policy API token. This design introduces a **tenant root (`Organization`)** and folds the
existing incident domain under it.

Two honesty flags carried forward from the product's real nature:

1. **IncidentIQ is an incident-response / on-call escalation platform**, not a vulnerability
   scanner. The multi-tenant + auth + RBAC core below is **domain-agnostic** and production-grade.
   The tenant tree's `APIs / API Endpoints / Scan History / Reports` are **product-domain
   surfaces to be defined later**; this document delivers the *foundation* + the explicitly
   requested model set. It does not fabricate a scanner.
2. **No Redis** means no shared in-memory store. Distributed rate limiting and lockout are
   therefore designed against **PostgreSQL + Nginx edge limiting** (see §8.4), which is the
   correct pattern for a single-node / few-node Gunicorn deployment without Redis.

---

## 1. High-level system architecture

```
                          ┌────────────────────────────────────────────┐
   Browser (React/TS) ──► │                   Nginx                     │
                          │  TLS termination · HTTP/2 · gzip/brotli     │
                          │  security headers · edge rate-limit         │
                          │  static SPA · reverse proxy /api            │
                          └───────────────┬────────────────────────────┘
                                          │ proxy_pass (unix socket)
                          ┌───────────────▼────────────────────────────┐
                          │        Gunicorn (process manager)           │
                          │   N × UvicornWorker (async ASGI)            │
                          │  ┌──────────────────────────────────────┐  │
                          │  │            FastAPI app                │  │
                          │  │  Middleware stack (outer→inner):     │  │
                          │  │   1 RequestID / structured logging   │  │
                          │  │   2 SecurityHeaders                  │  │
                          │  │   3 CORS                             │  │
                          │  │   4 GZip                             │  │
                          │  │   5 RateLimit (DB-backed, auth only) │  │
                          │  │   6 TenantContext (resolve org)      │  │
                          │  │                                      │  │
                          │  │  Routers → Dependencies → Services   │  │
                          │  │            → Repositories → ORM      │  │
                          │  └──────────────────────────────────────┘  │
                          └───────┬───────────────────────┬────────────┘
                                  │                        │
                       ┌──────────▼─────────┐   ┌──────────▼───────────┐
                       │    PostgreSQL 15+   │   │   SMTP relay (email) │
                       │  (single database,  │   │  verify / invite /   │
                       │   tenant-scoped     │   │  reset via aiosmtplib│
                       │   rows)             │   └──────────────────────┘
                       └─────────────────────┘
```

**Request lifecycle (authenticated call):**

1. Nginx terminates TLS, applies edge rate limits, forwards to Gunicorn via a unix socket.
2. Middleware assigns a request id, sets security headers, handles CORS/GZip.
3. `get_current_user` dependency validates the **access JWT**, loads the user.
4. `get_current_org` resolves the **active organization** from the JWT `org` claim and
   verifies active membership; rejects otherwise.
5. `require_permission("resource.action")` computes the user's **effective permissions**
   for that org and authorizes (or 403).
6. Service layer runs business logic; **every repository query is tenant-scoped** by
   `organization_id`. Sensitive mutations write an `AuditLog` row.
7. Standardized JSON envelope is returned; errors go through a global exception handler.

---

## 2. Backend folder structure

Single FastAPI project, modular by concern (not microservices).

```
Backend/
├── alembic/
│   ├── versions/
│   └── env.py
├── alembic.ini
├── pyproject.toml                 # or requirements.txt
├── .env.example
├── gunicorn.conf.py
├── app/
│   ├── main.py                    # app factory, middleware, router mounting
│   ├── core/
│   │   ├── config.py              # Pydantic Settings (env-driven)
│   │   ├── security.py            # Argon2 hashing, JWT encode/decode, token utils
│   │   ├── logging.py             # structured logging + request id
│   │   ├── ratelimit.py           # DB-backed limiter (auth endpoints)
│   │   ├── exceptions.py          # AppError hierarchy + handlers
│   │   └── constants.py           # permission catalog, default roles
│   ├── db/
│   │   ├── base.py                # DeclarativeBase, naming convention, mixins
│   │   ├── session.py             # engine, sessionmaker, get_db dependency
│   │   └── seed.py                # permission catalog + system-role seeding
│   ├── models/                    # SQLAlchemy 2.0 typed models (one per file)
│   │   ├── organization.py  user.py  role.py  permission.py
│   │   ├── project.py  invitation.py  session.py  token.py
│   │   ├── audit_log.py  notification.py  api_key.py
│   │   ├── security_policy.py  user_preference.py
│   │   └── domain/                # existing incident domain, now org-scoped
│   │       ├── responder.py  escalation_policy.py  incident.py  call_log.py
│   ├── schemas/                   # Pydantic v2 request/response DTOs
│   │   ├── auth.py org.py user.py role.py project.py session.py common.py …
│   ├── api/
│   │   ├── deps.py                # get_db, get_current_user, get_current_org,
│   │   │                          # require_permission, pagination params
│   │   └── v1/
│   │       ├── router.py          # aggregates all v1 routers under /api/v1
│   │       ├── auth.py org.py users.py roles.py projects.py
│   │       ├── sessions.py invitations.py audit.py api_keys.py …
│   ├── services/                  # business logic (no HTTP, no ORM leakage)
│   │   ├── auth_service.py  token_service.py  org_service.py
│   │   ├── user_service.py  rbac_service.py  invitation_service.py
│   │   ├── session_service.py  audit_service.py  email_service.py
│   │   └── ratelimit_service.py
│   ├── repositories/              # tenant-scoped data access
│   │   ├── base.py                # TenantRepository[T] (auto org filter)
│   │   └── *.py
│   ├── middleware/
│   │   ├── security_headers.py  request_context.py
│   └── utils/
│       ├── ua_parser.py  slug.py  pagination.py  password_policy.py
├── templates/email/               # Jinja2 email templates
│   ├── verify.html invite.html reset.html
└── tests/
    ├── conftest.py
    └── test_auth.py test_rbac.py test_tenancy.py …
```

**Frontend** (auth surface) lives in the existing `frontend/`; new auth pages are added under
`src/pages/auth/` with `src/features/auth/` (API hooks via TanStack Query, RHF forms, zod
schemas). See §12.

---

## 3. Authentication architecture

### 3.1 Token model

| Token | Type | Lifetime | Storage | Purpose |
|-------|------|----------|---------|---------|
| **Access** | JWT (HS256/RS256) | 15 min | client memory / Authorization header | authorize API calls |
| **Refresh** | opaque 256-bit random | 7d (or 30d w/ *Remember me*) | **httpOnly, Secure, SameSite=Strict cookie**; hash stored server-side | mint new access tokens |
| Email-verify | opaque, hashed | 24h, single-use | `email_verification_tokens` | verify email |
| Password-reset | opaque, hashed | 1h, single-use | `password_reset_tokens` | reset password |
| Invitation | opaque, hashed | configurable (default 7d) | `invitations` | join an org |

**Access JWT claims:**
```json
{
  "sub": "<user_uuid>", "org": "<org_uuid>", "sid": "<session_uuid>",
  "typ": "access", "roles": ["admin"], "iat": ..., "exp": ..., "jti": "..."
}
```
`roles` is a convenience hint only — **authorization always re-resolves effective permissions
server-side** (never trust the token for permission decisions).

### 3.2 Refresh-token rotation with reuse detection (token families)

- Each login creates a **Session** and an initial **RefreshToken** (a *family*, keyed by
  `session_id`). Only the SHA-256 hash of the secret is stored.
- `/auth/refresh` verifies the presented token hash, checks it is **not already rotated/revoked**,
  then **rotates**: marks the old token `rotated_at`, issues a new refresh token in the same
  family, and returns a fresh access token.
- **Reuse detection:** if a token that was already rotated (or revoked) is presented, the entire
  **family (session) is revoked** — this is the canonical stolen-token defense. An `AuditLog`
  `security.refresh_reuse_detected` is written.
- Logout revokes the current session; logout-all revokes every session for the user.

### 3.3 Flow diagrams

**Organization registration + email verification**
```
Client                         API                              DB / Email
  │  POST /auth/register        │                                 │
  │  {org fields, owner, pwd} ─►│ validate slug unique            │
  │                             │ validate password strength      │
  │                             │ Argon2 hash password            │
  │                             │ tx: create Organization ────────► organizations
  │                             │     create User (owner, unverified)► users
  │                             │     seed default Roles ─────────► roles + role_permissions
  │                             │     assign Owner role ──────────► user_roles
  │                             │     create default Project ─────► projects
  │                             │     create UserPreference/Settings
  │                             │     issue email-verify token ───► email_verification_tokens
  │                             │ send verification email ────────────────────► SMTP
  │  201 {org, needsVerify} ◄───│                                 │
  │                             │                                 │
  │  GET /verify?token=…        │                                 │
  │  POST /auth/verify-email ──►│ hash+lookup, check expiry/used  │
  │                             │ mark user.email_verified=true   │
  │                             │ consume token                   │
  │  200 OK ◄───────────────────│  → client proceeds to onboarding/login
```

**Login (with lockout + session/device)**
```
POST /auth/login {email, password, remember_me}
  → find user by email (org resolved from membership; email is globally unique)
  → if user.locked_until > now  → 423 Locked
  → verify Argon2 hash
      ├─ fail: increment failed_login_count; if ≥ threshold set locked_until (+backoff);
      │        AuditLog auth.login_failed; return 401 (generic message)
      └─ ok:   reset failed_login_count
  → if not email_verified → 403 (verification required)
  → parse User-Agent + IP → create Session (device/browser/os/ip)
  → create RefreshToken (family = session); TTL = 30d if remember_me else 7d
  → set refresh cookie (httpOnly/Secure/SameSite=Strict); return access JWT + user/org
  → AuditLog auth.login_succeeded; update LoginHistory
```

**Refresh rotation**
```
POST /auth/refresh  (refresh cookie)
  → hash token, lookup RefreshToken
  → if not found / revoked / already rotated:
        revoke whole family (session); AuditLog security.refresh_reuse_detected; 401
  → if expired: revoke; 401
  → rotate: old.rotated_at=now, new token in same family; new access JWT
  → touch Session.last_activity; set new refresh cookie; 200
```

**Forgot / reset password**
```
POST /auth/forgot-password {email}
  → always return 202 (no user enumeration)
  → if user exists & active: issue single-use reset token (1h), email link
POST /auth/reset-password {token, new_password}
  → validate token (hash/expiry/used), password strength
  → Argon2 rehash; consume token; REVOKE ALL SESSIONS (force re-login)
  → AuditLog auth.password_reset
```

**Invitation acceptance**
```
Admin: POST /users/invite {email, role_id, project_ids[], expires_in}
  → create Invitation (hashed token, status=pending); email link
Invitee: POST /auth/accept-invitation {token, full_name, password}
  → validate token; create User in the inviting org (email_verified=true)
  → assign role + project memberships; consume invitation
  → auto-login (session + tokens); AuditLog user.invitation_accepted
```

---

## 4. Authorization (RBAC) architecture

### 4.1 Model

- **Permission** — global catalog, immutable, format `resource.action`
  (e.g. `projects.create`, `users.invite`, `audit_logs.read`).
- **Role** — belongs to an **Organization**; `is_system` flag for the seeded defaults
  (Owner/Admin/…). Custom roles are org-defined.
- **RolePermission** — M2M Role↔Permission.
- **UserRole** — assigns a Role to a User **within an org** (org-level role).
- **ProjectMember** — optional **project-scoped** role for finer isolation.
- **Effective permissions** = union of permissions from all org-level roles the user holds
  (plus project-scoped roles when evaluating a project resource). `Owner` implies `*`.

### 4.2 Permission catalog (resources × actions)

Resources: `users, roles, projects, apis, endpoints, scans, reports, audit_logs, api_keys, org_settings, billing`.
Actions: `create, read, update, delete, manage` (`manage` ⊇ the others where sensible), plus
verbs `users.invite`, `users.suspend`, `roles.assign`, `org.transfer_ownership`,
`sessions.revoke_any`.

### 4.3 Default role → permission matrix (excerpt)

| Permission group | Owner | Admin | Security Eng | Developer | QA | Auditor | Viewer |
|---|---|---|---|---|---|---|---|
| org_settings.manage | ✓ | ✓ | – | – | – | – | – |
| org.transfer_ownership | ✓ | – | – | – | – | – | – |
| users.invite / update / suspend | ✓ | ✓ | – | – | – | – | – |
| roles.manage / assign | ✓ | ✓ | – | – | – | – | – |
| projects.create / delete | ✓ | ✓ | ✓ | – | – | – | – |
| projects.read / update | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (read) |
| apis/endpoints.manage | ✓ | ✓ | ✓ | ✓ | – | – | – |
| scans.create / read | ✓ | ✓ | ✓ | ✓ | ✓(read) | ✓(read) | ✓(read) |
| reports.read | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| audit_logs.read | ✓ | ✓ | – | – | – | ✓ | – |
| api_keys.manage | ✓ | ✓ | ✓ | – | – | – | – |

(Full matrix is code-defined in `core/constants.py` and seeded per org.)

### 4.4 Enforcement

```python
# api/deps.py  (representative)
def require_permission(*needed: str):
    async def _dep(
        user: User = Depends(get_current_user),
        org: Organization = Depends(get_current_org),
        db: AsyncSession = Depends(get_db),
    ) -> User:
        perms = await rbac_service.effective_permissions(db, user.id, org.id)
        if "*" in perms or all(p in perms for p in needed):
            return user
        raise AppError.forbidden(missing=needed)
    return _dep

# usage
@router.post("/projects", dependencies=[Depends(require_permission("projects.create"))])
```

`effective_permissions` is cached **per-request** (not cross-request, since no Redis) and
recomputed each request from `user_roles → role_permissions`.

---

## 5. Multi-tenant architecture

**Model:** shared database, shared schema, **row-level tenancy** via `organization_id` on every
tenant-owned table (NOT NULL, indexed, FK → `organizations.id`). This is the pragmatic choice for
"thousands of orgs" without Docker/Redis, and keeps migrations and ops simple.

**Org resolution:** the active org is taken from the **access token's `org` claim** and validated
against an **active membership** (`user_roles`/`ProjectMember`) on every request. A user may
belong to multiple orgs; switching org mints a new token with a different `org` claim after
re-verifying membership. (Subdomain/`X-Org-Slug` supported as a secondary hint but never as the
authority.)

**Enforcement — defense in depth:**

1. **`get_current_org`** dependency: rejects if the token's org ≠ a live membership.
2. **`TenantRepository`** base: automatically injects `WHERE organization_id = :current_org`
   into every read/write; there is no un-scoped query path in feature code.
3. **Write guard:** on create/update, `organization_id` is set from context, never from the
   request body (body-supplied org ids are ignored/rejected).
4. **Object-fetch guard:** single-row fetches filter by `(id, organization_id)`; a foreign id
   returns 404 (not 403 — avoids existence disclosure across tenants).

```python
# repositories/base.py  (representative)
class TenantRepository(Generic[T]):
    model: type[T]
    def __init__(self, db: AsyncSession, org_id: uuid.UUID):
        self.db, self.org_id = db, org_id
    def _scoped(self):
        return select(self.model).where(self.model.organization_id == self.org_id)
    async def get(self, id_) -> T | None:
        return await self.db.scalar(self._scoped().where(self.model.id == id_))
    async def create(self, **data) -> T:
        obj = self.model(organization_id=self.org_id, **data)  # org from context only
        self.db.add(obj); await self.db.flush(); return obj
```

**Cross-org access is impossible** because (a) org is derived from verified membership, never the
request body, and (b) all queries carry the tenant filter with no bypass path.

---

## 6. Database design

### 6.1 Conventions

- SQLAlchemy 2.0 typed models (`Mapped[...]`, `mapped_column`), `DeclarativeBase`.
- PKs: UUID (`uuid4`, stored as native `UUID`).
- Every tenant table: `organization_id` FK (NOT NULL, indexed), `created_at`, `updated_at`.
- Naming convention set for deterministic constraint/index names (clean Alembic diffs).
- Soft-delete via `deleted_at` on user-facing entities; hard FKs `ON DELETE CASCADE` where a
  child cannot outlive its parent (tokens, sessions, memberships).
- Unique constraints are **composite with `organization_id`** where names must be unique *per org*
  (e.g. role name, project slug). `organizations.slug` and `users.email` are globally unique.

### 6.2 Tables (fields condensed; representative typed model shown for the core two)

```python
# models/organization.py
class Organization(Base):
    __tablename__ = "organizations"
    id:        Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid4)
    name:      Mapped[str]
    slug:      Mapped[str]  = mapped_column(unique=True, index=True)
    website:   Mapped[str | None]
    industry:  Mapped[str | None]
    size:      Mapped[str | None]        # e.g. "1-10", "11-50", …
    country:   Mapped[str | None]
    timezone:  Mapped[str] = mapped_column(default="UTC")
    owner_id:  Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    is_active: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())

# models/user.py
class User(Base):
    __tablename__ = "users"
    id:            Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid4)
    organization_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    email:         Mapped[str] = mapped_column(unique=True, index=True)
    full_name:     Mapped[str]
    password_hash: Mapped[str]
    status:        Mapped[str] = mapped_column(default="active")   # active|invited|suspended
    email_verified: Mapped[bool] = mapped_column(default=False)
    failed_login_count: Mapped[int] = mapped_column(default=0)
    locked_until:  Mapped[datetime | None]
    last_login_at: Mapped[datetime | None]
    deleted_at:    Mapped[datetime | None]
    created_at:    Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at:    Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())
    __table_args__ = (Index("ix_users_org_status", "organization_id", "status"),)
```

Condensed field lists for the rest:

| Table | Key fields |
|-------|-----------|
| **roles** | id, organization_id, name, description, is_system, created_at · UNIQUE(org_id, name) |
| **permissions** | id, code (`resource.action`, unique), resource, action, description |
| **role_permissions** | role_id FK, permission_id FK · PK(role_id, permission_id) |
| **user_roles** | id, user_id FK, role_id FK, organization_id FK, created_at · UNIQUE(user_id, role_id) |
| **projects** | id, organization_id, name, slug, description, status, created_by · UNIQUE(org_id, slug) |
| **project_members** | id, project_id FK, user_id FK, role_id FK(nullable), created_at · UNIQUE(project_id, user_id) |
| **invitations** | id, organization_id, email, role_id, project_ids(JSON), token_hash, status(pending/accepted/expired/revoked), invited_by, expires_at, accepted_at |
| **sessions** | id, user_id, organization_id, device_name, browser, os, ip_address, user_agent, is_trusted(bool), last_activity_at, expires_at, revoked_at, created_at |
| **refresh_tokens** | id, session_id FK(CASCADE), user_id, token_hash(unique,index), issued_at, expires_at, rotated_at, revoked_at, replaced_by_id |
| **password_reset_tokens** | id, user_id, token_hash(unique), expires_at, used_at |
| **email_verification_tokens** | id, user_id, token_hash(unique), expires_at, used_at |
| **audit_logs** | id, organization_id(index), actor_user_id(nullable), action, resource_type, resource_id, ip_address, user_agent, metadata(JSONB), created_at(index) |
| **notifications** | id, organization_id, user_id, type, title, body, read_at, created_at |
| **api_keys** | id, organization_id, project_id(nullable), name, key_prefix, key_hash(unique), scopes(JSON), created_by, last_used_at, expires_at, revoked_at |
| **security_policies** | id, organization_id, key, value(JSONB), updated_by, updated_at (password rules, session TTL, lockout thresholds, MFA-future) |
| **user_preferences** | id, user_id(unique), organization_id, theme, locale, timezone, notification_prefs(JSONB) |
| **login_history** | id, user_id, organization_id, ip_address, user_agent, success(bool), reason, created_at |

### 6.3 ER diagram

```mermaid
erDiagram
    ORGANIZATION ||--o{ USER : has
    ORGANIZATION ||--o{ ROLE : defines
    ORGANIZATION ||--o{ PROJECT : owns
    ORGANIZATION ||--o{ INVITATION : issues
    ORGANIZATION ||--o{ AUDIT_LOG : records
    ORGANIZATION ||--o{ API_KEY : issues
    ORGANIZATION ||--o{ SECURITY_POLICY : configures
    ORGANIZATION ||--o| USER : owned_by

    USER ||--o{ USER_ROLE : assigned
    ROLE ||--o{ USER_ROLE : granted_to
    ROLE ||--o{ ROLE_PERMISSION : has
    PERMISSION ||--o{ ROLE_PERMISSION : in

    PROJECT ||--o{ PROJECT_MEMBER : includes
    USER ||--o{ PROJECT_MEMBER : member_of
    ROLE ||--o{ PROJECT_MEMBER : scoped_role

    USER ||--o{ SESSION : opens
    SESSION ||--o{ REFRESH_TOKEN : mints
    USER ||--o{ PASSWORD_RESET_TOKEN : requests
    USER ||--o{ EMAIL_VERIFICATION_TOKEN : requests
    USER ||--o{ NOTIFICATION : receives
    USER ||--o| USER_PREFERENCE : has
    USER ||--o{ LOGIN_HISTORY : logs
    USER ||--o{ AUDIT_LOG : actor

    PROJECT ||--o{ INCIDENT : scopes
    ORGANIZATION ||--o{ ESCALATION_POLICY : owns
    ORGANIZATION ||--o{ RESPONDER : owns
    INCIDENT ||--o{ CALL_LOG : has
```

(The last block shows the **existing incident domain** re-parented under Organization/Project.)

---

## 7. API structure

- Base path `/api/v1`. Versioned. JSON only.
- **Standard response envelope** and **error envelope**:

```json
// success (list)
{ "data": [ … ], "pagination": { "page":1,"page_size":20,"total":137,"pages":7 } }
// error
{ "error": { "code":"forbidden","message":"Missing permission","details":{"missing":["projects.create"]},
             "request_id":"req_abc123" } }
```

- **Pagination:** `?page=&page_size=` (max 100). **Sorting:** `?sort=-created_at`.
  **Filtering:** typed query params per resource. **Search:** `?q=`. All validated by Pydantic.

### 7.1 Endpoint map

| Method | Path | Permission | Notes |
|---|---|---|---|
| POST | `/auth/register` | public | org + owner + verify email |
| POST | `/auth/login` | public | rate-limited, lockout |
| POST | `/auth/refresh` | cookie | rotation + reuse detection |
| POST | `/auth/logout` | auth | revoke current session |
| POST | `/auth/logout-all` | auth | revoke all sessions |
| POST | `/auth/verify-email` | public+token | |
| POST | `/auth/forgot-password` | public | 202 always (no enumeration) |
| POST | `/auth/reset-password` | public+token | revokes all sessions |
| POST | `/auth/change-password` | auth | requires current password |
| POST | `/auth/accept-invitation` | public+token | creates user + auto-login |
| GET | `/organization` | `org_settings.read` | current org |
| PATCH | `/organization` | `org_settings.manage` | |
| POST | `/organization/transfer-ownership` | `org.transfer_ownership` | owner only |
| GET | `/users` | `users.read` | paginate/filter/search |
| POST | `/users/invite` | `users.invite` | |
| PATCH | `/users/{id}` | `users.update` | role change, suspend/activate |
| DELETE | `/users/{id}` | `users.delete` | soft-delete |
| GET/POST/PATCH/DELETE | `/roles` `/roles/{id}` | `roles.*` | custom roles CRUD |
| POST | `/roles/{id}/assign` | `roles.assign` | |
| GET/POST/PATCH/DELETE | `/projects` `/projects/{id}` | `projects.*` | |
| GET | `/sessions` | auth | own sessions + device info |
| DELETE | `/sessions/{id}` | auth | revoke selected |
| GET | `/audit-logs` | `audit_logs.read` | filter by actor/action/date |
| GET/POST/DELETE | `/api-keys` | `api_keys.manage` | secret shown once |
| GET | `/invitations` · POST resend/cancel | `users.invite` | |

---

## 8. Security architecture

| Area | Control |
|------|---------|
| **Password hashing** | Argon2id (`argon2-cffi`), tuned time/memory cost; auto-rehash on login when params change. |
| **Password policy** | min length 12, complexity + breach-ish heuristics, block org/email-derived; validated server-side (`utils/password_policy.py`). |
| **Access tokens** | short-lived JWT; algorithm pinned; `jti`; server never trusts token roles for authz. |
| **Refresh tokens** | opaque, hashed at rest, **rotated with family reuse-detection**; httpOnly/Secure/SameSite=Strict cookie. |
| **Account lockout** | `failed_login_count` + exponential `locked_until`; per-account (DB-backed, works across workers). |
| **Rate limiting** | Auth endpoints: DB-backed sliding window keyed by IP+email. **Edge:** Nginx `limit_req` (primary defense). Honest note: without Redis, app-level limits are DB-backed (durable, cross-worker) — accepted trade-off. |
| **SQL injection** | ORM parameterized queries only; no string SQL. |
| **XSS** | API returns JSON (no HTML); frontend never renders untrusted HTML; strict CSP header. |
| **CORS** | explicit allowlist from settings; credentials only for the SPA origin. |
| **Security headers** | HSTS, `X-Content-Type-Options`, `X-Frame-Options=DENY`, `Referrer-Policy`, `Content-Security-Policy`, `Permissions-Policy` (middleware). |
| **Input validation** | Pydantic v2 everywhere; reject unknown fields (`extra="forbid"`). |
| **Audit logging** | every auth event + sensitive mutation → `audit_logs` (actor, ip, ua, metadata). |
| **Least privilege** | per-endpoint permission deps; tenant scoping; DB role with only needed grants. |
| **Secrets** | env-only (`core/config.py`); never in VCS; `.env` chmod 600; rotate JWT secret with key-id support. |
| **Enumeration** | forgot-password & cross-tenant fetches return non-revealing responses. |

---

## 9. Deployment (Ubuntu + Gunicorn + Nginx, no Docker)

```
Ubuntu 22.04 LTS
├── PostgreSQL 15 (local or managed) — dedicated DB + least-priv role
├── Python 3.11 venv at /opt/incidentiq/venv
├── App at /opt/incidentiq/app (git deploy)
├── Gunicorn (systemd service) → unix socket /run/incidentiq.sock
│     workers = 2×CPU+1, worker_class = uvicorn.workers.UvicornWorker
├── Nginx → TLS (Certbot), reverse proxy /api → socket, serves built SPA
└── systemd: incidentiq-api.service (EnvironmentFile=/etc/incidentiq/env)
```

**Release steps:** `git pull` → `pip install -r requirements.txt` → `alembic upgrade head`
→ `systemctl reload incidentiq-api` (graceful) → build/ship frontend `dist/`.

`gunicorn.conf.py`, the systemd unit, and an Nginx server block (with `limit_req_zone`,
`proxy_pass` to the socket, gzip, security headers, SPA `try_files`) are provided in the
implementation phase. Zero-downtime via Gunicorn graceful reload; DB migrations are
backward-compatible (expand/contract).

---

## 10. Environment variables (`.env.example`)

```
APP_ENV=production
SECRET_KEY=…                     # JWT signing (rotateable; key-id aware)
ACCESS_TOKEN_TTL_MIN=15
REFRESH_TOKEN_TTL_DAYS=7
REFRESH_TOKEN_TTL_DAYS_REMEMBER=30
DATABASE_URL=postgresql+psycopg://iq:***@localhost:5432/incidentiq
CORS_ORIGINS=https://app.incidentiq.example
COOKIE_DOMAIN=.incidentiq.example
COOKIE_SECURE=true
ARGON2_TIME_COST=3
ARGON2_MEMORY_COST_KIB=65536
LOGIN_MAX_ATTEMPTS=5
LOGIN_LOCK_MINUTES=15
SMTP_HOST=…  SMTP_PORT=587  SMTP_USER=…  SMTP_PASSWORD=…  SMTP_FROM="IncidentIQ <no-reply@…>"
FRONTEND_BASE_URL=https://app.incidentiq.example
RATE_LIMIT_AUTH_PER_MIN=10
```

---

## 11. Production readiness checklist

- [ ] Alembic migrations reproducible from empty DB; expand/contract for zero-downtime.
- [ ] Argon2 params load-tested; auto-rehash verified.
- [ ] Refresh rotation + reuse-detection tested (steal-and-replay revokes family).
- [ ] Tenant isolation tests: user A can never read/write org B (403/404, never leak).
- [ ] RBAC matrix tested per role incl. deny paths.
- [ ] Lockout + rate limit verified across multiple workers.
- [ ] Security headers + CSP + HSTS verified (observatory scan).
- [ ] Email deliverability (SPF/DKIM/DMARC) for verify/invite/reset.
- [ ] Audit log coverage for all sensitive actions.
- [ ] Backups + PITR for PostgreSQL; restore rehearsed.
- [ ] Structured logs + request ids; error tracking wired.
- [ ] Load test target concurrency; graceful reload verified.
- [ ] Secrets in systemd EnvironmentFile (600), not VCS.

---

## 12. Frontend (auth surface)

- **Stack alignment:** current frontend is JSX (not TS) with a custom design system (tokens,
  `components/ui`), **not shadcn**. Delivering the requested TS + shadcn/ui + TanStack Query +
  RHF + zod stack means introducing TypeScript and shadcn incrementally under `src/features/auth/`
  (this is a decision to confirm — see below).
- **Pages:** Login, Register Organization (multi-step: company → owner → verify), Verify Email,
  Forgot Password, Reset Password, Accept Invitation, Organization Onboarding wizard.
- **Patterns:** TanStack Query for auth API + token refresh interceptor; RHF + zod for
  interactive validation; Framer Motion page transitions; loading skeletons; the existing
  premium dark/glass theme; WCAG AA; mobile-first.

---

## 13. Implementation roadmap (proposed phases)

1. **Foundation** — Postgres + Alembic + typed `Base`/mixins + `core` (config, security/Argon2,
   JWT, exceptions) + `get_db`. Migrate existing SQLite data or start fresh (decision).
2. **Tenancy + Auth core** — Organization/User/Session/RefreshToken models; register/login/
   refresh/logout/logout-all; email verification; SMTP service.
3. **RBAC** — Permission catalog + seeding; Role/UserRole/RolePermission; `require_permission`.
4. **Org & user management** — invitations, users CRUD, roles CRUD, ownership transfer, sessions/
   devices, audit logging, notifications.
5. **API keys + security policies + preferences**; fold incident domain under org/project.
6. **Frontend auth pages** (TS/shadcn or existing design system — decision).
7. **Hardening** — rate limiting, headers, tests, deployment (Gunicorn/Nginx/systemd), checklist.
```

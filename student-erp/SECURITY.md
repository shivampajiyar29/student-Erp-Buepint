# Identity security review • Phase 1 baseline

## Trust boundaries

- Each account has exactly one school and role. The two fake HTTPS origins map to operator-provisioned UUIDs. API calls require a matching TLS server name and allowed Host. The anonymous bootstrap creates a host-only random pre-session. Login queries use the school in that pre-session. After login the school comes from an authenticated, encrypted server-side session in Redis. Supplied school selectors are rejected. Do not put an unconfigured forwarding proxy in front of this local server.
- Only a full ticket plus a matching DB session, active user, current version, unexpired idle/absolute deadlines and staff MFA allow business requests. Tickets rotate at activation, password verification, enrolment and completed MFA. Pre-auth lasts 10 minutes, full session at most 8 hours, idle limit 30 minutes with renewal at one-minute granularity. Password reset and role/status changes invalidate previous sessions and grants. Login and OTP counters allow five attempts per 15-minute window, reset on successful verification. IP limits also cover login, activation and recovery. Counters fail closed on Redis timeout. Tune for shared school networks before rollout.
- Database work uses interactive serializable Prisma transactions and parameterized transaction-local set_config. All six tables have enabled and forced RLS for reads and writes. erp_app is a non-owner with limited DML. It cannot modify historical audit rows. Only separate bootstrap credentials may provision the school. RLS isolates tenants for normal application queries. A compromised application or privileged DB operator remains a serious risk. Same-school record checks are in the application.
- Usernames are lookup digests, passwords use Argon2id with 64 MiB, 3 passes, one lane and random 16-byte salts. TOTP seeds, privacy details and Redis tickets use AES-256-GCM with record-specific additional authenticated data. The master is generated locally. Production requires managed keys, lifecycle controls and rotation planning.
- Never expose a recovery grant, MFA setup secret or live credential in chat, email logs or a screenshot. API data is not placed in localStorage. CSRF uses an explicit header bound to the current ticket and exact HTTPS Origin on mutations. Security headers include per-response CSP nonces.
- Events contain action codes, opaque handles and outcome. They are still sensitive. Mutation and audit insert commit together. Errors return generic responses. Access denials with known session context are recorded separately. Bad transport, malformed bodies and unknown sessions do not all produce database events.

## Access contract

All routes below have prefix /api/v1. Unlisted operations are refused.

| Route | Allowed caller | Restrictions |
|---|---|---|
| GET /auth/bootstrap | pre-auth or existing session | fixed school origin, no business records |
| POST /auth/login | pre-auth | school-bound credentials |
| POST /auth/activate or /auth/recovery | pre-auth | single-use, purpose-bound 30 minute token |
| POST /auth/mfa/enrol or /auth/mfa/verify | pending staff | grant-backed first binding or current factor, increasing OTP counter |
| POST /auth/logout | ticket holder | current ticket only |
| GET /me | all full sessions | own minimal profile |
| GET or POST /users | super admin | own school directory or non-super invitation |
| PATCH /users/{id} | super admin | other non-super account, expected version, staff-only role changes |
| GET /audit | super admin | latest 100 redacted school events |
| GET or POST /privacy/requests | all full sessions | own requests, independent officer required |
| GET /privacy/cases | office admin | assigned cases only |
| GET or PATCH /privacy/cases/{id} | office admin | assigned record, one transition out of OPEN |

## OWASP Top 10:2025 tracking

| Category | Evidence or control | Further release work |
|---|---|---|
| A01 | Tenant RLS, role and peer-denial tests | Extend to each future module |
| A02 | TLS, cookie, CSP and grant checks | Validate production proxy and images |
| A03 | npm lockfile and audit | Container scan, SBOM and provenance |
| A04 | Argon2id and authenticated field encryption | Key rotation, backup encryption and recovery drills |
| A05 | Prisma queries, tagged parameters, strict input | Broader fuzz and parser testing |
| A06 | One-use grants and independent privacy review | Review operator identity proofing |
| A07 | Staff TOTP, replay tests, timeouts and throttling | Evaluate passkeys and phishing resistance |
| A08 | Bound tickets, MFA counter and optimistic version | Signed release artifacts |
| A09 | Append-only audit and generic failure events | External immutable evidence, alert routing and retention |
| A10 | Redis timeout, failed audit rollback and context isolation tests | Infrastructure failover and full incident exercise |

## Limits before selling

This is a development release. Role and request lists show at most 100 rows. Hindi covers sign-in and selected self-service prompts. Administrative labels remain in English. Case review tracks state only. Access fulfilment, lawful corrections and erasure, retention schedules, processor controls and escalation require documented school procedures. Separate school contracts and legal review remain necessary. No automatic deletion of education records. Expired session and grant rows require maintenance before production. Concurrent conflicts may return a generic unavailable response. A lost private invitation or interrupted enrolment may require verified operator recovery. Current school origins are intentionally fixed to two local examples.

The custom HTTPS server co-hosts Next and Nest for local development. A compromise affects both. Never expose local PostgreSQL, cache, dev credentials or operator terminal. Container deployment, security testing by an independent auditor, vendor due diligence, backup/restore, monitoring and DPDP sign-off are pending. Use fake data only.

References for review include [OWASP Top 10](https://top10.owasp.org/), [password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) and [PostgreSQL RLS](https://www.postgresql.org/docs/current/ddl-rowsecurity.html).

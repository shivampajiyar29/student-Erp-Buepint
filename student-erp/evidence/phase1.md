# Phase 1 verification (archived) • 28 December 2026

The final test run used synthetic identities in two isolated schools. Actual runs used native services in a private workspace.

| Check | Result |
|---|---|
| Prisma schema validation and generation, lockfile dry run, NestJS TypeScript compile, production Next.js build | Passed |
| Runtime | Node 24.24.0, PostgreSQL 17.12, Redis 7.4.7, Chromium 158 |
| HTTPS, browser and integration suite | 19 passed, 0 failed, 0 skipped |
| Dependency audit | Four initial high-severity findings addressed by transitive dependency overrides. Final npm audit reported 0 known vulnerabilities. |
| Both Compose YAML files | Parsed and validated individually against the Compose specification JSON schema |
| Shell scripts | sh -n syntax checks passed |
| Docker image build, Compose startup and container test wrapper | Not run. No Docker executable or daemon available in the workspace. |

The browser test exercised a 360px-wide Chromium viewport, English/Hindi toggle, student login, layout width and logout. Staff enrolment and OTP flows were exercised over HTTPS. No real SMS, email, payment or student records were used. The certificate is self-signed for local development. Browser automation allowed the local certificate, and HTTPS integration tests supplied the local certificate explicitly.

The SQL migration was applied directly to PostgreSQL under a separate administrator before running the application as erp_app. Native services ran on loopback. The operator and HTTPS endpoints were exercised against the real database, not mocks. For failure injection, the test deliberately paused the disposable Redis server. REQUEST_UNAVAILABLE was expected. Tests included cross-tenant RLS writes, record ownership, grant reuse, borrowed cookies, role revocation, OTP replay, lockout, atomic audit rollback and concurrent tenant context isolation.

See evidence/test-results.txt, evidence/build.txt and evidence/npm-audit.json. A passing suite does not certify production security or legal compliance.

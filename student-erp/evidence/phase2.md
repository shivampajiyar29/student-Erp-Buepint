# Phase 2 checkpoint • 28 December 2026

Read evidence/test-results.txt for the full test list. Real PostgreSQL 17.12, Redis 7.4.7, Node 24.24, Chromium 158, a loopback S3-compatible emulator and ClamAV with a single artificial test signature ran in a disposable environment. The application was built with TypeScript, Prisma and Next.js. Docker services were not started in this workspace. YAML was validated against the Compose schema. No live antivirus signature database, real student identities or external providers were used.

The first set covers sign-in, six roles, MFA, revocation, rate limiting, CSRF, session expiry, restricted database privileges, RLS, tenant reuse, audit history and privacy requests. The second uses synthetic authenticated sessions and tests the school workflows over HTTPS. A server-side scanner received bytes over ClamD INSTREAM. A clean fixture made the encrypted object round trip. The synthetic marker was rejected. These are integration checks only. No malware or external security assessment was involved.

For an existing installation preserve master keys and volumes and follow SCHOOL.md. For the final cumulative project use the latest release's upgrade guide. This checkpoint deliberately blocks fee-gated enrolment until verified payment is added in Phase 3.

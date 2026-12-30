# student-Erp-Buepint

Vidya Student ERP is a full-stack school management project with a separate browser-only presentation demo. The project is intended for fictional or synthetic data only.

- [Full-stack source](student-erp/)
- [Setup instructions](student-erp/README.md)
- [School workflows](student-erp/SCHOOL.md)
- [Security review](student-erp/SECURITY.md)
- [Verification report](student-erp/VERIFICATION.md)
- [Original ZIP archive](archives/Student-ERP-Phase-2%281%29.zip)
- [Public standalone demo](https://vidya-school-erp-demo-7p5r.sg-studios-7351.chatgpt.site/)

## Explore the ERP

Click a card to expand its details here. Click again to collapse it.

### Full-stack architecture

<table>
<tr><td align="center" valign="top" colspan="6">
<details>
<summary><picture><img src="docs/cards/0.svg" width="54%" alt="HTTPS server · Routing"></picture></summary>
<p><strong>HTTPS server</strong> · Routing</p>
<p>The school hostname identifies the institution. The shared server sends page requests to Next.js and API requests to NestJS.</p>
<p>An unknown school hostname returns 403 before either handler runs.</p>
<a href="student-erp/apps/api/main.ts">View main.ts</a>
</details>
</td></tr>
<tr><td align="center" valign="top" colspan="3">
<details>
<summary><picture><img src="docs/cards/1.svg" width="87%" alt="Next.js portal · Interface"></picture></summary>
<p><strong>Next.js portal</strong> · Interface</p>
<p>The portal displays the school workspace. The browser loads the page and static assets from the same HTTPS server as the API.</p>
<p>The standalone presentation in dist/ runs separately with sample data.</p>
<a href="student-erp/apps/api/main.ts">View main.ts</a>
</details>
</td><td align="center" valign="top" colspan="3">
<details>
<summary><picture><img src="docs/cards/2.svg" width="87%" alt="NestJS API · Access control"></picture></summary>
<p><strong>NestJS API</strong> · Access control</p>
<p>The gateway checks the session and the requested operation. School services apply role and record permissions.</p>
<p>A teacher can take attendance only for an assigned section.</p>
<a href="student-erp/apps/api/controller.ts">View controller.ts</a>
</details>
</td></tr>
<tr><td align="center" valign="top" colspan="2">
<details>
<summary><picture><img src="docs/cards/3.svg" width="87%" alt="Redis · Sessions"></picture></summary>
<p><strong>Redis</strong> · Sessions</p>
<p>Redis keeps encrypted session tickets and counters for request limits. The API checks these before allowing protected operations.</p>
<p>Signing out invalidates the session. School records stay in PostgreSQL.</p>
<a href="student-erp/apps/api/session.ts">View session.ts</a>
</details>
</td><td align="center" valign="top" colspan="2">
<details>
<summary><picture><img src="docs/cards/4.svg" width="87%" alt="PostgreSQL · School records"></picture></summary>
<p><strong>PostgreSQL</strong> · School records</p>
<p>Prisma sets the institution context inside a transaction. Row-level security separates records belonging to different schools.</p>
<p>Audited changes and their audit events commit together.</p>
<a href="student-erp/apps/api/core.ts">View core.ts</a>
</details>
</td><td align="center" valign="top" colspan="2">
<details>
<summary><picture><img src="docs/cards/5.svg" width="87%" alt="ClamAV → MinIO · Documents"></picture></summary>
<p><strong>ClamAV → MinIO</strong> · Documents</p>
<p>The API scans uploads in memory and validates file contents before storing encrypted documents in a private bucket.</p>
<p>If scanning fails, the file is not stored.</p>
<a href="student-erp/apps/api/files.ts">View files.ts</a>
</details>
</td></tr>
</table>

The standalone demo runs entirely in the browser. [View the full request path](docs/vidya-architecture.svg).

### From admission to attendance

<details>
<summary><picture><img src="docs/cards/6.svg" width="94%" alt="Start application · Parent"></picture></summary>
<p><strong>Start application</strong> · Parent</p>
<p>Choose the academic year to open a draft. Child details and documents come later.</p>
<p>The office must verify guardian authority before the parent gives consent.</p>
<a href="student-erp/apps/api/school.ts">View school.ts</a>
</details>

<details>
<summary><picture><img src="docs/cards/7.svg" width="94%" alt="Verify guardian · Office Admin"></picture></summary>
<p><strong>Verify guardian</strong> · Office Admin</p>
<p>Check the adult’s identity and authority outside the ERP. Record a non-personal evidence reference.</p>
<p>The ERP stores a keyed digest of the reference. A checkbox alone does not prove authority.</p>
<a href="student-erp/apps/api/school.ts">View school.ts</a>
</details>

<details>
<summary><picture><img src="docs/cards/8.svg" width="94%" alt="Consent and submit · Parent"></picture></summary>
<p><strong>Consent and submit</strong> · Parent</p>
<p>Review the notice and give consent before entering child details. Attach the required documents and submit for review.</p>
<p>The application accepts up to eight PDF, JPEG or PNG files, each at most 5 MiB.</p>
<a href="student-erp/apps/api/files.ts">View files.ts</a>
</details>

<details>
<summary><picture><img src="docs/cards/9.svg" width="94%" alt="Review application · Office Admin"></picture></summary>
<p><strong>Review application</strong> · Office Admin</p>
<p>Review the submitted application and check available seats before approval.</p>
<p>Return it for edits, reject it or approve it. Only approval leads to enrolment.</p>
<a href="student-erp/apps/api/school.ts">View school.ts</a>
</details>

<details>
<summary><picture><img src="docs/cards/10.svg" width="94%" alt="Enrol student · Office Admin"></picture></summary>
<p><strong>Enrol student</strong> · Office Admin</p>
<p>Link the approved application to a student account. Assign the admission number, section, roll and first attendance date.</p>
<p>A fee-gated year blocks enrolment in this version. A demo receipt cannot clear it.</p>
<a href="student-erp/apps/api/school.ts">View school.ts</a>
</details>

<details>
<summary><picture><img src="docs/cards/11.svg" width="94%" alt="Record attendance · Teacher"></picture></summary>
<p><strong>Record attendance</strong> · Teacher</p>
<p>Select an assigned section, date and period. Mark every eligible student before saving the batch.</p>
<p>Saving finalises the register. Office staff can correct it with a reason within the configured window.</p>
<a href="student-erp/apps/api/school.ts">View school.ts</a>
</details>

[School workflow guide](student-erp/SCHOOL.md) · [Full workflow diagram](docs/vidya-workflow.svg)

**Prefer a side panel?** Open [Vidya Explorer](docs/Vidya-Explorer.html), select **Download raw file** and open the saved HTML in your browser.

## What this project contains

### Full-stack ERP

The implementation in `student-erp/` contains:

- Six roles: Super Admin, Office Admin, Teacher, Accountant, Student and Parent.
- Password authentication with Argon2id and MFA with TOTP.
- Activation and account recovery grants.
- Session rotation, expiry, logout and replay protection.
- CSRF, origin validation, secure cookies and security headers.
- PostgreSQL with Prisma and tenant-level row-level security.
- Redis-backed sessions and rate limiting.
- Academic years, sections, subjects and teacher assignments.
- Admission applications, consent, evidence, approval and seat allocation.
- Private S3-compatible document storage and ClamAV scanning.
- Student records, guardian verification and class placements.
- Attendance registration and audited corrections.
- Privacy requests and independent Office Admin review.
- Audit events for account and operational actions.

### Standalone demo

The `dist/` directory is a browser-only school ERP presentation with:

- Role switching for all six roles.
- Attendance editing and saving.
- Admission previews and consent simulation.
- Sample fee receipts.
- Student result review and publishing.
- Notices and activity logs.
- School name, logo and colour customization.

The demo has no backend, real authentication or server-side database. Do not enter personal information.

## Technology

| Area | Technology |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript |
| API | NestJS 11, Express 5 |
| Database | PostgreSQL 17, Prisma 7 |
| Cache/session store | Redis 7.4 |
| Object storage | S3-compatible MinIO |
| Document scanning | ClamAV |
| Authentication | Argon2id, TOTP |
| PDF and image handling | pdf-lib, Sharp |
| Validation | Zod |
| Testing | Node test runner, Playwright-compatible Chromium |
| Local infrastructure | Docker Compose |

## Project structure

```text
.
├── dist/                     # Browser-only demo
├── student-erp/
│   ├── apps/
│   │   ├── api/              # NestJS API and ERP services
│   │   └── web/              # Next.js portal
│   ├── prisma/               # Prisma schema and SQL migrations
│   ├── scripts/              # Setup, health and test helpers
│   ├── tests/                # HTTPS and integration tests
│   └── evidence/             # Build and verification records
├── archives/                 # Original uploaded ZIP
└── checks.cjs                # Standalone demo tests
```

## Request checks and tenant isolation

The custom HTTPS server serves the Next.js frontend and NestJS API together.

1. The host name maps the request to one of two fictional institutions.
2. IP and identity limits restrict requests.
3. Redis verifies the encrypted server-side session.
4. Prisma opens a serializable transaction.
5. PostgreSQL transaction context sets the institution tenant.
6. Role and record permissions determine the allowed operation.
7. Audited mutations and audit records are committed together.

Selected sensitive fields use AES-256-GCM encryption. PostgreSQL row-level security provides database-level tenant isolation, while the application role is restricted and cannot own or bypass RLS.

## Run the standalone demo

From the repository root:

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open `http://127.0.0.1:8080/`.

Choose **Customize school** to preview a name, logo and colour theme. Branding remains in the browser's local storage. Sample records reset when the page reloads.

## Test the standalone demo

Use Node.js 22 or newer:

```sh
node --test checks.cjs
```

No package installation is needed. The tests use a simulated DOM.

## Run the full-stack project

Docker Compose v2, Node 24.24+, and OpenSSL are required. From the repository root:

```sh
cd student-erp
sh scripts/setup.sh
docker compose up --build -d --wait
```

Follow [student-erp/README.md](student-erp/README.md) for the school hostnames, certificate setup and account activation steps.

## Verification

The recorded full-stack evidence reports 29 passing integration tests covering authentication, MFA, cross-school isolation, privacy workflows, document scanning, admissions, attendance, Redis failures and database security.

The standalone demo has 10 passing tests covering role rendering, attendance, admissions, payments, notices, reports, branding and logo validation.

These checks are development verification only. They do not replace an independent security audit or legal and privacy review.

## Important limitations

- This project is for synthetic or fictional data only.
- The standalone demo is not a real ERP backend.
- Fee-gated enrolment requires payment handling from a later phase.
- Automatic record deletion and retention workflows are not implemented.
- Administration labels are not fully localized.
- Production payment, messaging, backup, monitoring and incident workflows are pending.
- Real-school use requires operator procedures, legal review and independent security validation.

## Credits

Lucide icon license information is in `dist/lucide-license.txt`.

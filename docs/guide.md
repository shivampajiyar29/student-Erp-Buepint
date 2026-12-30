# Vidya ERP guide

## Component 1

### HTTPS server · Routing

The school hostname identifies the institution. The shared server sends page requests to Next.js and API requests to NestJS.

> An unknown school hostname returns 403 before either handler runs.

[View main.ts](../student-erp/apps/api/main.ts) · [Back to diagram](../README.md#full-stack-architecture)

---

## Component 2

### Next.js portal · Interface

The portal displays the school workspace. The browser loads the page and static assets from the same HTTPS server as the API.

> The standalone presentation in dist/ runs separately with sample data.

[View main.ts](../student-erp/apps/api/main.ts) · [Back to diagram](../README.md#full-stack-architecture)

---

## Component 3

### NestJS API · Access control

The gateway checks the session and the requested operation. School services apply role and record permissions.

> A teacher can take attendance only for an assigned section.

[View controller.ts](../student-erp/apps/api/controller.ts) · [Back to diagram](../README.md#full-stack-architecture)

---

## Component 4

### Redis · Sessions

Redis keeps encrypted session tickets and counters for request limits. The API checks these before allowing protected operations.

> Signing out invalidates the session. School records stay in PostgreSQL.

[View session.ts](../student-erp/apps/api/session.ts) · [Back to diagram](../README.md#full-stack-architecture)

---

## Component 5

### PostgreSQL · School records

Prisma sets the institution context inside a transaction. Row-level security separates records belonging to different schools.

> Audited changes and their audit events commit together.

[View core.ts](../student-erp/apps/api/core.ts) · [Back to diagram](../README.md#full-stack-architecture)

---

## Component 6

### ClamAV → MinIO · Documents

The API scans uploads in memory and validates file contents before storing encrypted documents in a private bucket.

> If scanning fails, the file is not stored.

[View files.ts](../student-erp/apps/api/files.ts) · [Back to diagram](../README.md#full-stack-architecture)

---

## Step 1

### Start application · Parent

Choose the academic year to open a draft. Child details and documents come later.

> The office must verify guardian authority before the parent gives consent.

[View school.ts](../student-erp/apps/api/school.ts) · [Back to diagram](../README.md#from-admission-to-attendance)

---

## Step 2

### Verify guardian · Office Admin

Check the adult’s identity and authority outside the ERP. Record a non-personal evidence reference.

> The ERP stores a keyed digest of the reference. A checkbox alone does not prove authority.

[View school.ts](../student-erp/apps/api/school.ts) · [Back to diagram](../README.md#from-admission-to-attendance)

---

## Step 3

### Consent and submit · Parent

Review the notice and give consent before entering child details. Attach the required documents and submit for review.

> The application accepts up to eight PDF, JPEG or PNG files, each at most 5 MiB.

[View files.ts](../student-erp/apps/api/files.ts) · [Back to diagram](../README.md#from-admission-to-attendance)

---

## Step 4

### Review application · Office Admin

Review the submitted application and check available seats before approval.

> Return it for edits, reject it or approve it. Only approval leads to enrolment.

[View school.ts](../student-erp/apps/api/school.ts) · [Back to diagram](../README.md#from-admission-to-attendance)

---

## Step 5

### Enrol student · Office Admin

Link the approved application to a student account. Assign the admission number, section, roll and first attendance date.

> A fee-gated year blocks enrolment in this version. A demo receipt cannot clear it.

[View school.ts](../student-erp/apps/api/school.ts) · [Back to diagram](../README.md#from-admission-to-attendance)

---

## Step 6

### Record attendance · Teacher

Select an assigned section, date and period. Mark every eligible student before saving the batch.

> Saving finalises the register. Office staff can correct it with a reason within the configured window.

[View school.ts](../student-erp/apps/api/school.ts) · [Back to diagram](../README.md#from-admission-to-attendance)

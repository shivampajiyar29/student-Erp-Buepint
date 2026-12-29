# Admission and attendance

## Local school setup

For a fresh development installation use README.md. The application needs private S3 storage and ClamAV. The Compose file provisions a development bucket, internal credentials and a scanner. Allow time for its initial signature update. The local fake signature under tests is solely for a scanner integration test. The live scanner needs a current, complete virus database.

For an existing Phase 1 installation preserve .env, TLS files, database volumes and master key. Back up first. Add independent random STORE_ID, STORE_SECRET and STORE_ROOT values (20, 48 and 48 hex digits respectively) with OpenSSL. Recreate db with the new mount, then run the following once before starting the new portal.

```sh
docker compose up -d --wait db
docker compose exec -T db psql -U postgres -v ON_ERROR_STOP=1 -f /school.sql
docker compose up -d --build --wait
```

1. Super admin creates independent office, teacher, parent and student accounts. Share one-time invitations securely. The school operator keeps the mapping of account IDs. Use synthetic records only.
2. Office opens Classes, chooses a non-overlapping academic year, attendance period count (1 means daily), weekends, holiday dates, admission fee policy and attendance correction window. Create sections, set seat limits, add subjects and assign teachers by account ID. Dates are inclusive, Asia/Kolkata. Calendars are immutable in this release.
3. Parent starts an application with year only. Office must check adult identity and authority through an approved external process. Record a non-personal evidence reference. The system stores a keyed digest. A checkbox is not proof by itself. Do not submit identity numbers. Parent reviews notice and gives affirmative consent before uploading documents or entering child data.
4. Upload PDF, JPEG or PNG files up to 5 MiB each, maximum 8. The API scans in memory before storage, validates content, stores encrypted bytes under random private keys and verifies integrity on retrieval. A scanner failure blocks storage. Do not enable public bucket reads. Clean up orphaned objects from interrupted transactions under a reviewed retention procedure.
5. Office reviews the submitted record and returns, rejects or approves it. On approval issue an admission number, choose the student account and roll and set the first date. Fee-gated years block enrolment until server-side payment clearance is enabled. Student login activation alone gives no records. Office can correct records, verify additional guardians, revoke links and move a student between sections. Withdrawal pauses student processing and requires manual review. No records are automatically erased.
6. Teacher opens Attendance and chooses their section, date and period. Every eligible student must have one explicit state. Saving finalises the entire batch. Office can correct with a reason within the selected window. Parents and students see only authorised history. Alerts and percentages require separate messaging and reporting rules. A class transfer retains prior placements.
7. Use the Privacy tab to raise a case. Reference the application or admission ID in the protected request when requesting a child record review. The reviewer must verify authority separately. No automated fulfilment.

## Limitations

The two local schools are fixtures. Configure actual school rules and obtain legal review before introducing real records. Manual authority and case handling require trained staff. This version uses one required school-operations purpose, no optional marketing. Re-consent following withdrawal, adult student cases and legal holds need an operator review. Records and admission files have no automatic deletion enabled.

# Vidya • Student ERP • Phases 1–2

**Local development with fake accounts only.** Next.js + TypeScript and a NestJS module share a single HTTPS listener. Prisma uses PostgreSQL through the restricted erp_app role. Redis keeps encrypted session tickets and atomic rate counters. Two fictional schools use separate origins. Start with [school workflows](SCHOOL.md). See [verification](VERIFICATION.md) for what ran and [security](SECURITY.md) for limits.

## Local run • Hinglish

Linux, macOS ya Windows par WSL mein Docker Compose v2, Node 24.24+ aur OpenSSL chahiye. ZIP extract karke student-erp folder mein terminal kholo. Setup ek baar chalana hai. Docker commands ka yahan end-to-end verification pending hai.

```sh
sh scripts/setup.sh
docker compose up --build -d --wait
docker compose exec portal node dist/operator.js lotus.localhost:8443 initial principal01
```

1. Terminal ek 30-minute, single-use activation code dikhayega. Code private rakho. Ye password nahi hai. Agar terminal code ko logs mein capture karta hai toh private terminal use karo.
2. Browser mein [Lotus School](https://lotus.localhost:8443/) kholo. Self-signed certificate ki wajah se warning aa sakti hai. Sirf apni local development copy ke liye certificate fingerprint match karo. `openssl x509 -in .local/cert.pem -noout -fingerprint -sha256` se fingerprint milega. Browser trust store mein zarurat padne par sirf local test profile ke liye certificate trust karo. Agar hostname resolve nahi hota, dono school hostnames ko 127.0.0.1 par map karo.
3. **First sign in** select karo, code aur 15–128 character ka unique password daalo. Authenticator app mein private setup key ko time-based, SHA-1, 6 digits, 30 seconds par add karo. Device clock automatic rakho. Current code ek baar enter karo.
4. Agli baar username `principal01`, password aur naya authenticator code use karo. Ek OTP dobara accept nahi hota. **Accounts** mein fictional users invite karo. User ko username aur activation code private channel par do. Account ID ka mapping sirf authorised school directory mein rakho. ERP username ka keyed digest store karta hai.
5. Pehle ek OFFICE_ADMIN activate karo. Privacy request usi school ke kisi doosre active, MFA-enrolled office admin ko assign hoti hai. Office admin ko apni request ke liye doosra reviewer chahiye. Reviewer unavailable ho toh request 409 ke saath block hoti hai.
6. [River School](https://river.localhost:8443/) ke liye pehli command mein host ko river.localhost:8443 se replace karke alag initial account banao. Dono school ke cookies alag hain.
7. Band karne ke liye `docker compose down` chalao. Named volumes ko preserve karo. Existing database ke saath .env replace mat karna. Secrets kho jaane par encrypted data ya login hashes inaccessible ho sakte hain.

### Account recovery

School operator must independently verify the account holder and authority before recovery. This is a manual trust boundary. No SMS or email bypass. Recovery immediately invalidates all existing sessions, password and factor for the named account. Deliver the resulting single-use token privately. The user chooses **Recovery**, sets a new password and re-enrols MFA if staff. The same process covers an expired invite or an interrupted first-time setup with a lost pending cookie. Never run recovery merely to test an active person's account.

```sh
docker compose exec portal node dist/operator.js lotus.localhost:8443 recovery principal01
```

### Tests

```sh
sh scripts/test.sh
```

The wrapper selects an isolated, randomly named Compose project. It builds a test-only image with Chromium, starts fresh database and cache volumes, runs the suite and removes only that project's volumes. It needs Docker and network access for the initial build. Do not point tests at a shared instance. Tests deliberately pause their own Redis for 2.7 seconds. The script uses sh and requires executable OpenSSL and Node on the host for initial setup.

For direct execution on isolated infrastructure, use Node 24.24, a freshly provisioned PostgreSQL 17 database, Redis 7.4 and a Playwright-compatible Chromium binary. Install with `npm ci --ignore-scripts` and build with `npm run build`. Provision with an owner via `psql -X -v ON_ERROR_STOP=1` using scripts/init.sql with the migration paths mapped to /migration.sql and /school.sql. Export PG_APP, LOTUS and RIVER for that psql process. Use a private Redis configured with CACHE_PASS. Runtime defaults to loopback ports 55432 and 56379. Provide STORE_URL, STORE_ID and STORE_SECRET for a private vidya-private S3 bucket and SCAN_HOST for ClamAV on port 3310. Provide only runtime secrets to the app, never PG_ADMIN. Set PG_HOST, PG_PORT, REDIS_HOST, REDIS_PORT as needed. Run `npm start` with runtime environment loaded, then `TEST_FIXTURES=yes CHROME=/absolute/path/to/chromium npm test` in a second terminal with the same runtime environment. The suite requires empty test accounts at startup.

## Project map

| Location | Responsibility |
|---|---|
| apps/api/main.ts | TLS, headers, Next and Nest boot, runtime DB role checks |
| apps/api/controller.ts | Default-deny request gateway and failure handling |
| apps/api/core.ts | Prisma tenant transaction, cryptography, grant and audit functions |
| apps/api/session.ts | Authenticated tickets, origin checks and throttling |
| apps/api/identity.ts | Password, activation, recovery and TOTP transitions |
| apps/api/resources.ts | Role permissions, account administration, audit and privacy |
| apps/api/operator.ts | Private operator terminal for bootstrap and recovery |
| apps/web/app | Responsive portal with English and Hindi sign-in |
| prisma | Prisma model and reviewed SQL migration covering six tables |
| scripts | Local development bootstrap, health check and disposable test runner |
| tests | HTTPS, browser, Redis and PostgreSQL integration tests |


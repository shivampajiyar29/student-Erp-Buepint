const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const https = require("node:https");
const fs = require("node:fs");
const { TOTP } = require("otpauth");
const {
  db,
  within,
  cache,
  random,
  digest,
  verify,
  hash,
  open,
  seal,
  audit,
} = require("../dist/core");
const { operator } = require("../dist/operator");
const { chromium } = require("playwright-core");
const a = process.env.LOTUS,
  b = process.env.RIVER;
const password = random(),
  canary = "FAKE-PRIVATE-" + random();
if (process.env.TEST_FIXTURES !== "yes")
  throw Error("Disposable empty test schools only");
class Browser {
  constructor(site = "lotus") {
    this.host = site + ".localhost:8443";
    this.cookie = "";
    this.csrf = "";
  }
  async call(
    path,
    body,
    expected = 200,
    method = body ? "POST" : "GET",
    extra = {},
  ) {
    const headers = {
      Host: this.host,
      Cookie: this.cookie,
      Origin: "https://" + this.host,
      "X-CSRF-Token": this.csrf,
      "Content-Type": "application/json",
      ...extra,
    };
    const result = await new Promise((resolve, reject) => {
      const req = https.request(
        {
          host: "127.0.0.1",
          port: 8443,
          servername: this.host.split(":")[0],
          method,
          headers,
          path: "/api/v1/" + path,
          ca: fs.readFileSync(".local/cert.pem"),
        },
        (res) => {
          let text = "";
          res.on("data", (b) => (text += b));
          res.on("end", () =>
            resolve({
              status: res.statusCode,
              headers: res.headers,
              body: JSON.parse(text),
            }),
          );
        },
      );
      req.on("error", reject);
      req.end(body ? JSON.stringify(body) : undefined);
    });
    assert.equal(
      result.status,
      expected,
      method + " " + path + " received " + result.status,
    );
    this.headers = result.headers;
    if (result.headers["set-cookie"])
      this.cookie = result.headers["set-cookie"][0].split(";")[0];
    if (result.body.csrf) this.csrf = result.body.csrf;
    return result.body;
  }
  async boot() {
    return this.call("auth/bootstrap");
  }
  async activate(token, staff = true) {
    await this.boot();
    const out = await this.call("auth/activate", { token, password });
    if (!staff) {
      this.user = out.user;
      return;
    }
    assert.equal(out.step, "enrol");
    await this.call("me", null, 401);
    const { seed } = await this.call("auth/mfa/enrol", {});
    this.totp = new TOTP({ secret: seed });
    this.code = this.totp.generate();
    this.user = (await this.call("auth/mfa/verify", { code: this.code })).user;
  }
}
const admin = new Browser(),
  river = new Browser("river"),
  teacher = new Browser(),
  office = new Browser(),
  parent = new Browser(),
  student = new Browser(),
  accountant = new Browser();
const invite = async (login, role) =>
  (await admin.call("users", { login, role })).token;
before(async () => {
  await cache.connect();
});
after(async () => {
  cache.disconnect();
  await db.$disconnect();
});
test("Argon2id random salts, wrong passwords and encrypted-field context", async () => {
  const first = await hash(password);
  assert.match(first, /^argon2id/);
  assert.notEqual(first, await hash(password));
  assert(await verify(password, first));
  assert(!(await verify(random(), first)));
  assert.throws(() => open(seal(canary, a), b));
});
test("restricted non-owner, all tenant tables enforce RLS, missing tenant denied", async () => {
  const rows =
    await db.$queryRaw`SELECT c.relname, c.relrowsecurity AND c.relforcerowsecurity AND c.relowner<>r.oid AND NOT r.rolsuper AND NOT r.rolbypassrls AND NOT has_table_privilege(c.oid,'TRUNCATE') AS safe FROM pg_class c JOIN pg_roles r ON r.rolname=current_user WHERE relnamespace='public'::regnamespace AND relkind='r'`;
  assert.equal(rows.length, 18);
  assert(rows.every((x) => x.safe));
  assert.equal(await db.institution.count(), 0);
  assert.equal(await within(a, (tx) => tx.institution.count()), 1);
  await assert.rejects(
    within(a, (tx) =>
      tx.account.create({
        data: { institution_id: b, login: random(), role: "PARENT" },
      }),
    ),
  );
});
test("HTTPS security headers, CSRF, origin and tenant selector rejection", async () => {
  const c = new Browser();
  await c.boot();
  const h = c.headers;
  for (const text of [
    "__Host-erp=",
    "Secure",
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
  ])
    assert(h["set-cookie"][0].includes(text));
  assert.match(h["content-security-policy"], /nonce-/);
  assert(h["strict-transport-security"]);
  assert.match(h["cache-control"], /no-store/);
  await c.call("auth/login", {}, 403, "POST", { "X-CSRF-Token": "wrong" });
  await c.call("auth/login", {}, 403, "POST", {
    Origin: "https://river.localhost:8443",
  });
  await c.call(
    "auth/login",
    { institution_id: b, login: "abc", password },
    400,
  );
  await c.call("auth/login", {}, 403, "POST", { "X-Tenant-Id": b });
  await c.call("me?institution_id=x", null, 400);
  await c.call("auth/login", { x: "x".repeat(8500) }, 413);
});
test("both schools independently activate staff, pre-MFA blocked, grant single use", async () => {
  const token = await operator(admin.host, "initial", "first");
  await admin.activate(token);
  const other = new Browser();
  await other.boot();
  await other.call("auth/activate", { token, password }, 401);
  await river.activate(await operator(river.host, "initial", "first"));
  assert.equal(admin.user.role, "SUPER_ADMIN");
  assert.notEqual(admin.user.id, river.user.id);
  await assert.rejects(operator(admin.host, "initial", "newadmin"));
});
test("cross-school admin cannot read or mutate account, stolen cookie cannot switch schools", async () => {
  const { accounts } = await river.call("users");
  assert(!accounts.some((x) => x.id === admin.user.id));
  await river.call(
    "users/" + admin.user.id,
    { active: false, version: 1 },
    404,
    "PATCH",
  );
  const c = new Browser("river");
  c.cookie = admin.cookie;
  await c.call("me", null, 401);
  assert.equal((await admin.call("me")).user.active, true);
  await admin.call(
    "users/" + admin.user.id,
    { active: false, version: 1 },
    404,
    "PATCH",
  );
  await admin.call("users", { role: "SUPER_ADMIN", login: "rogue" }, 400);
});
test("invite five roles, every staff role requires TOTP, family cannot administer users", async () => {
  for (const [c, role] of [
    [office, "OFFICE_ADMIN"],
    [teacher, "TEACHER"],
    [accountant, "ACCOUNTANT"],
    [student, "STUDENT"],
    [parent, "PARENT"],
  ]) {
    await c.activate(
      await invite(role.toLowerCase(), role),
      !["PARENT", "STUDENT"].includes(role),
    );
    assert.equal((await c.call("me")).user.role, role);
    await c.call("users", null, 403);
    await c.call("audit", null, 403);
    await c.call(
      "users/" + admin.user.id,
      { active: false, version: 1 },
      403,
      "PATCH",
    );
  }
});
test("privacy requests scoped to requester and assigned independent officer, stored encrypted", async () => {
  const { id } = await parent.call("privacy/requests", {
    kind: "ACCESS",
    detail: canary,
  });
  assert.equal((await student.call("privacy/requests")).requests.length, 0);
  assert.equal((await parent.call("privacy/requests")).requests[0].id, id);
  await student.call("privacy/cases/" + id, null, 403);
  await teacher.call(
    "privacy/cases/" + id,
    { state: "RESOLVED" },
    403,
    "PATCH",
  );
  assert.equal((await office.call("privacy/cases/" + id)).detail, canary);
  const stored = await within(a, (t) => t.privacy.findFirst({ where: { id } }));
  assert(!stored.detail.includes(canary));
  assert.equal(await within(b, (t) => t.privacy.count({ where: { id } })), 0);
  await office.call("privacy/cases/" + id, { state: "RESOLVED" }, 200, "PATCH");
  await office.call("privacy/cases/" + id, { state: "DECLINED" }, 409, "PATCH");
});
test("TOTP replay rejected, OTP attempts locked, invalid login locked", async () => {
  const c = new Browser();
  await c.boot();
  await c.call("auth/login", { login: "teacher", password });
  await c.call("auth/mfa/verify", { code: teacher.code }, 401);
  for (let i = 0; i < 4; i++)
    await c.call("auth/mfa/verify", { code: teacher.code }, 401);
  await c.call("auth/mfa/verify", { code: teacher.code }, 429);
  const d = new Browser();
  await d.boot();
  for (let i = 0; i < 5; i++)
    await d.call("auth/login", { login: "parent", password: random() }, 401);
  await d.call("auth/login", { login: "parent", password }, 429);
});
test("role change revokes active session, stale version rejected and disabled account denied", async () => {
  const p = "users/" + accountant.user.id;
  await admin.call(p, { role: "TEACHER", version: 1 }, 200, "PATCH");
  await accountant.call("me", null, 401);
  await admin.call(p, { active: false, version: 1 }, 409, "PATCH");
  await admin.call(p, { active: false, version: 2 }, 200, "PATCH");
  const c = new Browser();
  await c.boot();
  await c.call("auth/login", { login: "accountant", password }, 401);
});
test("operator recovery revokes session, requires fresh factor and prevents grant reuse", async () => {
  const token = await operator(admin.host, "recovery", "office_admin");
  await office.call("me", null, 401);
  const c = new Browser();
  await c.boot();
  assert.equal(
    (await c.call("auth/recovery", { token, password: random() })).step,
    "enrol",
  );
  await c.call("me", null, 401);
  const d = new Browser();
  await d.boot();
  await d.call("auth/recovery", { token, password }, 401);
});
test("audit immutable, redacted, no cross-tenant writes, rollback clears context", async () => {
  const events = (await admin.call("audit")).events;
  assert(events.some((x) => x.result === "DENIED"));
  for (const value of [password, canary, "office_admin", admin.cookie])
    assert(!JSON.stringify(events).includes(value));
  await assert.rejects(within(a, (tx) => tx.audit.deleteMany()));
  await assert.rejects(
    within(a, (tx) => tx.audit.updateMany({ data: { actor: "changed" } })),
  );
  await assert.rejects(
    within(a, async (tx) => {
      await audit(tx, a, "test", "rollback");
      throw Error();
    }),
  );
  assert.equal(
    await within(a, (tx) => tx.audit.count({ where: { action: "rollback" } })),
    0,
  );
  assert.equal(await db.audit.count(), 0);
  assert.equal(
    (
      await within(b, (tx) =>
        tx.account.updateMany({
          where: { id: student.user.id },
          data: { active: false },
        }),
      )
    ).count,
    0,
  );
});
test("logout invalidates copied session and idle timeout rejects active cookie", async () => {
  const c = new Browser();
  c.cookie = student.cookie;
  await student.call("auth/logout", {});
  await c.call("me", null, 401);
  await within(b, (tx) =>
    tx.session.updateMany({ data: { idle: new Date(0) } }),
  );
  await river.call("me", null, 401);
});
test("mobile Chromium 360px: password sign-in, Hindi switch, no horizontal overflow, sign out", async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME,
    headless: true,
    args: [
      "--disable-dev-shm-usage",
      "--no-proxy-server",
      "--host-resolver-rules=MAP lotus.localhost 127.0.0.1",
    ],
  });
  try {
    const p = await browser.newPage({
      ignoreHTTPSErrors: true,
      viewport: { width: 360, height: 760 },
      isMobile: true,
    });
    p.setDefaultTimeout(7000);
    const errors = [];
    p.on("pageerror", () => errors.push("page error"));
    p.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text().slice(0, 130));
    });
    await p.goto("https://lotus.localhost:8443/");
    await p.locator("input[name=login]").waitFor();
    await p.getByText("हिन्दी").click();
    await p.getByText("स्वागत है").waitFor();
    await p.getByText("English").click();
    await p.locator("[name=login]").fill("student");
    await p.locator("[name=password]").fill(password);
    await p.getByRole("button", { name: /Continue/ }).click();
    await p.getByRole("heading", { name: /student/i }).waitFor();
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.getByText("Sign out").click();
    await p.locator("[name=login]").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
test("fresh staff password sign-in still requires authenticator, session rotation and expiry", async () => {
  const c = new Browser();
  await c.boot();
  const pre = c.cookie;
  const login = await c.call("auth/login", { login: "first", password });
  assert.equal(login.step, "verify");
  assert.notEqual(c.cookie, pre);
  const pending = c.cookie;
  await c.call("audit", null, 401);
  const code = admin.totp.generate({ timestamp: Date.now() + 30000 });
  await c.call("auth/mfa/verify", { code });
  assert.notEqual(c.cookie, pending);
  assert.equal((await c.call("me")).user.role, "SUPER_ADMIN");
  await within(a, (t) =>
    t.session.updateMany({
      where: { digest: digest(c.cookie.split("=")[1]) },
      data: { expires: new Date(0) },
    }),
  );
  await c.call("me", null, 401);
  assert.equal((await c.boot()).stage, "pre");
});
test("denied same-role peer access and cross-school privacy case update", async () => {
  const peer = new Browser();
  await peer.activate(await invite("office_peer", "OFFICE_ADMIN"));
  const id = (await parent.call("privacy/requests")).requests[0].id;
  await peer.call("privacy/cases/" + id, null, 404);
  await peer.call("privacy/cases/" + id, { state: "DECLINED" }, 404, "PATCH");
  const other = new Browser("river");
  const fresh = new Browser("river");
  await fresh.boot();
  await fresh.call("auth/login", { login: "first", password });
  await fresh.call("auth/mfa/verify", {
    code: river.totp.generate({ timestamp: Date.now() + 30000 }),
  });
  const { token } = await fresh.call("users", {
    login: "office_peer",
    role: "OFFICE_ADMIN",
  });
  await other.activate(token);
  await other.call("privacy/cases/" + id, null, 404);
  await other.call("privacy/cases/" + id, { state: "DECLINED" }, 404, "PATCH");
  assert.equal(
    (await parent.call("privacy/requests")).requests[0].state,
    "RESOLVED",
  );
});
test("Redis timeout denies authenticated access without returning any data", async () => {
  await cache.call("CLIENT", "PAUSE", "2700", "ALL");
  const result = await admin.call("me", null, 503);
  assert.deepEqual(result, { error: "UNAVAILABLE" });
  await new Promise((resolve) => setTimeout(resolve, 1100));
  assert.equal((await admin.call("me")).user.role, "SUPER_ADMIN");
});
test("a failing audit insert rolls back the preceding account mutation", async () => {
  await assert.rejects(
    within(a, async (tx) => {
      const changed = await tx.account.updateMany({
        where: { id: student.user.id },
        data: { active: false },
      });
      assert.equal(changed.count, 1);
      await audit(tx, b, "test", "invalid-tenant");
    }),
  );
  const account = await within(a, (tx) =>
    tx.account.findFirst({ where: { id: student.user.id } }),
  );
  assert.equal(account.active, true);
});
test("parallel pooled tenant reads cannot mix or leak context after a rollback", async () => {
  const labels = await Promise.all(
    Array.from({ length: 32 }, (_, i) =>
      within(i % 2 ? a : b, async (tx) => {
        const result = await tx.institution.findMany();
        assert.equal(result.length, 1);
        return result[0].institution_id;
      }),
    ),
  );
  assert(labels.every((label, i) => label === (i % 2 ? a : b)));
  assert.equal(await db.account.count(), 0);
});
test("deny unknown endpoints, role escalation, extra fields and raw secret exposure", async () => {
  await admin.call("unlisted", null, 404);
  await admin.call(
    "users/" + student.user.id,
    { role: "TEACHER", version: 1 },
    403,
    "PATCH",
  );
  await admin.call(
    "users/" + student.user.id,
    { institution_id: b, active: false, version: 1 },
    400,
    "PATCH",
  );
  const { accounts } = await admin.call("users");
  for (const row of accounts)
    assert.deepEqual(Object.keys(row).sort(), [
      "active",
      "handle",
      "id",
      "role",
      "version",
    ]);
});

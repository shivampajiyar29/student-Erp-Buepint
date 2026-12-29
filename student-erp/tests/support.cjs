const assert = require("node:assert/strict"),
  https = require("node:https"),
  fs = require("node:fs");
const { cache, db, within, random, digest } = require("../dist/core");
const { make, setTicket } = require("../dist/session");
if (process.env.TEST_FIXTURES !== "yes")
  throw Error("Disposable fixtures required");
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
      ...(body
        ? { "Content-Length": Buffer.byteLength(JSON.stringify(body)) }
        : {}),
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
}
async function fake(role, site = "lotus") {
  const school = process.env[site.toUpperCase()];
  const c = new Browser(site);
  const next = await within(school, async (tx) => {
    const user = await tx.account.create({
      data: {
        institution_id: school,
        login: digest(random()),
        password: "fixture-only",
        role,
      },
    });
    const t = make(school, "full", user);
    await tx.session.create({
      data: {
        institution_id: school,
        digest: t.id,
        uid: user.id,
        mfa: true,
        version: 1,
        idle: new Date(Date.now() + 1800000),
        expires: new Date(t.ticket.until),
      },
    });
    c.id = user.id;
    c.user = user;
    return t;
  });
  await setTicket(
    {
      cookie: (key, value) => {
        c.cookie = key + "=" + value;
      },
    },
    next,
  );
  c.csrf = next.ticket.csrf;
  return c;
}
const now = require("../dist/school").today(),
  a = process.env.LOTUS,
  b = process.env.RIVER;
const offset = (n) =>
  new Date(Date.parse(now) + n * 86400000).toISOString().slice(0, 10);
async function start() {
  await cache.connect();
  await cache.del(
    "rate:" + digest("ip:127.0.0.1"),
    "rate:" + digest("ip:::ffff:127.0.0.1"),
  );
}
async function stop() {
  cache.disconnect();
  await db.$disconnect();
}
module.exports = {
  fake,
  now,
  a,
  b,
  offset,
  start,
  stop,
  assert,
  db,
  within,
  random,
};

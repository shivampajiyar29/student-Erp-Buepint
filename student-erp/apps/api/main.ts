import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { ExpressAdapter } from "@nestjs/platform-express";
import express, { ErrorRequestHandler } from "express";
import next from "next";
import { readFileSync } from "node:fs";
import { createServer } from "node:https";
import { randomBytes } from "node:crypto";
import { ApiModule } from "./controller";
import { cache, db, schools } from "./core";

async function start() {
  const web = next({
    dev: false,
    dir: "apps/web",
    hostname: "localhost",
    port: 8443,
  });
  await web.prepare();
  const render = web.getRequestHandler();
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, done) => {
    const nonce = randomBytes(18).toString("base64");
    const csp =
      "default-src 'self'; script-src 'self' 'nonce-" +
      nonce +
      "' 'strict-dynamic'; style-src 'self' 'nonce-" +
      nonce +
      "'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; connect-src 'self'; img-src 'self' data:";
    res.set({
      "Content-Security-Policy": csp,
      "Strict-Transport-Security": "max-age=31536000",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
      "Cache-Control": "private, no-store",
    });
    if (!schools.has(req.headers.host || "")) return res.sendStatus(403);
    if (req.url.startsWith("/api/")) return done();
    if (
      req.method !== "GET" ||
      !(req.url === "/" || req.url.startsWith("/_next/static/"))
    )
      return res.sendStatus(404);
    req.headers["content-security-policy"] = csp;
    req.headers["x-nonce"] = nonce;
    delete req.headers.cookie;
    return render(req, res);
  });
  app.use(
    "/api/v1/applications/:id/files",
    express.json({ limit: "7mb", strict: true, inflate: false }),
  );
  app.use(express.json({ limit: "8kb", strict: true, inflate: false }));
  const badJson: ErrorRequestHandler = (err, _req, res, _next) => {
    res.status(err.status === 413 ? 413 : 400).json({ error: "INVALID_INPUT" });
  };
  app.use(badJson);
  const nest = await NestFactory.create(ApiModule, new ExpressAdapter(app), {
    logger: false,
    bodyParser: false,
    abortOnError: false,
  });
  await nest.init();
  await cache.connect();
  const flags = await db.$queryRaw<
    { safe: boolean }[]
  >`SELECT (current_user='erp_app' AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb AND NOT EXISTS (SELECT FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relkind='r' AND (c.relowner=pg_roles.oid OR NOT c.relrowsecurity OR NOT c.relforcerowsecurity))) AS safe FROM pg_roles WHERE rolname=current_user`;
  if (!flags[0]?.safe) throw Error();
  const server = createServer(
    {
      cert: readFileSync(".local/cert.pem"),
      key: readFileSync(".local/key.pem"),
      minVersion: "TLSv1.2",
      requestTimeout: 15000,
      headersTimeout: 10000,
    },
    app,
  );
  server.listen(8443, process.env.BIND || "127.0.0.1", () =>
    console.log("HTTPS_READY"),
  );
}
start().catch(() => {
  console.error("STARTUP_REFUSED");
  process.exit(1);
});

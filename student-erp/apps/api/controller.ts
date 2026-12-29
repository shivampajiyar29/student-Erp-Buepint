import { All, Controller, Req, Res, Module } from "@nestjs/common";
import { Request, Response } from "express";
import { ZodError } from "zod";
import { audit, cache, digest, within } from "./core";
import {
  check,
  cookie,
  limit,
  make,
  origin,
  principal,
  read,
  Refusal,
  setTicket,
} from "./session";
import { identity } from "./identity";
import { resources } from "./resources";

@Controller("api/v1")
class Gateway {
  @All("*path")
  async handle(@Req() r: Request, @Res() res: Response) {
    let tenant = "",
      actor = "anonymous",
      action = "denied";
    try {
      const school = origin(r);
      const ip = r.socket.remoteAddress!;
      await limit("ip:" + ip, 180, 60);
      const path = r.originalUrl.slice("/api/v1".length),
        op = r.method + " " + path;
      if (op === "GET /auth/bootstrap") {
        let existing;
        try {
          existing = await read(r, school);
        } catch (e) {
          if (!(e instanceof Refusal && e.status === 401)) throw e;
        }
        if (existing && existing.ticket.stage !== "pre") {
          const current = existing;
          try {
            await within(school, (tx) =>
              principal(tx, current.ticket, current.id),
            );
          } catch (e) {
            if (!(e instanceof Refusal && e.status === 401)) throw e;
            await cache.del("ticket:" + current.id);
            existing = undefined;
          }
        }
        const next = existing ? null : make(school, "pre");
        if (next) await setTicket(res, next);
        const t = existing?.ticket ?? next!.ticket;
        return res.json({
          csrf: t.csrf,
          stage: t.stage,
          seed: t.stage === "pending" ? t.seed : undefined,
        });
      }
      const { ticket: t, id } = await read(r, school);
      tenant = t.school;
      if (op.startsWith("POST /auth/") && op !== "POST /auth/logout") {
        action = "authentication";
        await limit("identity:" + school + ip, 40, 60);
        const out = await within(tenant, async (tx) => {
          const u = t.stage === "pre" ? undefined : await principal(tx, t, id);
          if (u) actor = u.handle;
          return identity(tx, t, op, r.body, ip, u);
        });
        await setTicket(res, out.next, id);
        if (out.reset) await cache.del("rate:" + digest(out.reset));
        return res.json({ ...out.data, csrf: out.next.ticket.csrf });
      }
      if (op === "POST /auth/logout") {
        check(
          r.body &&
            typeof r.body === "object" &&
            !Array.isArray(r.body) &&
            Object.keys(r.body).length === 0,
          400,
        );
        if (t.stage === "full")
          await within(tenant, async (tx) => {
            const u = await principal(tx, t, id);
            await tx.session.deleteMany({ where: { digest: id } });
            await audit(tx, tenant, u.handle, "logout");
          });
        await cache.del("ticket:" + id);
        res.clearCookie(cookie, {
          path: "/",
          secure: true,
          httpOnly: true,
          sameSite: "lax",
        });
        return res.json({ ok: true });
      }
      check(t.stage === "full", 401);
      const result = await within(tenant, async (tx) => {
        const u = await principal(tx, t, id);
        actor = u.handle;
        return resources(tx, u, op, r.body);
      });
      return res.json(result);
    } catch (e) {
      let status = ["P2002", "P2034", "P2003"].includes(
        (e as { code?: string })?.code ?? "",
      )
        ? 409
        : e instanceof Refusal
          ? e.status
          : e instanceof ZodError
            ? 400
            : 503;
      if (tenant && status !== 503) {
        try {
          await within(tenant, (tx) =>
            audit(tx, tenant, actor, action, undefined, "DENIED"),
          );
        } catch {
          status = 503;
        }
      }
      if (status === 503) console.error("REQUEST_UNAVAILABLE");
      return res.status(status).json({
        error:
          status === 429
            ? "TRY_LATER"
            : status === 503
              ? "UNAVAILABLE"
              : "REFUSED",
      });
    }
  }
}
@Module({ controllers: [Gateway] })
export class ApiModule {}

import { Request, Response } from "express";
import {
  cache,
  digest,
  open,
  random,
  same,
  seal,
  schools,
  staff,
  Tx,
  accountKey,
} from "./core";
import { Account } from "@prisma/client";
import { TLSSocket } from "node:tls";
export class Refusal extends Error {
  constructor(public status = 403) {
    super();
  }
}
export function check(ok: unknown, status = 403): asserts ok {
  if (!ok) throw new Refusal(status);
}
export const cookie = "__Host-erp";
export type Ticket = {
  school: string;
  csrf: string;
  stage: "pre" | "pending" | "full";
  uid?: string;
  version?: number;
  seed?: string;
  until: number;
};
export const limit = async (key: string, max: number, seconds = 900) => {
  const count = await cache.eval(
    "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n",
    1,
    "rate:" + digest(key),
    seconds,
  );
  check(Number(count) <= max, 429);
};
export function origin(r: Request) {
  const host = r.headers.host || "",
    sni = (r.socket as TLSSocket & { servername?: string }).servername;
  const school = schools.get(host);
  check(school && sni === host.split(":")[0]);
  check(
    !Object.keys(r.headers).some((k) =>
      /tenant|institution|school|^x-forwarded|^forwarded/.test(k),
    ),
  );
  check(!r.url.includes("?"), 400);
  if (r.method !== "GET") {
    check(r.headers.origin === "https://" + host);
    check(r.is("application/json"), 415);
  }
  return school;
}
export async function read(r: Request, school: string) {
  const values = (r.headers.cookie || "")
    .split(/;\s*/)
    .filter((c) => c.startsWith(cookie + "="));
  check(values.length === 1, 401);
  const raw = values[0].slice(cookie.length + 1);
  check(/^[\w-]{43}$/.test(raw), 401);
  const id = digest(raw),
    data = await cache.get("ticket:" + id);
  check(data, 401);
  const ticket: Ticket = JSON.parse(open(data, id));
  check(ticket.school === school && ticket.until > Date.now(), 401);
  if (r.method !== "GET") check(same(ticket.csrf, r.get("x-csrf-token") || ""));
  return { ticket, id };
}
export function make(
  school: string,
  stage: Ticket["stage"],
  u?: Account,
  seed?: string,
  until?: number,
) {
  const raw = random(),
    id = digest(raw);
  const ticket: Ticket = {
    school,
    stage,
    uid: u?.id,
    version: u?.version,
    csrf: random(),
    seed,
    until: until ?? Date.now() + (stage === "full" ? 28800000 : 600000),
  };
  return { raw, id, ticket };
}
export async function setTicket(
  res: Response,
  next: ReturnType<typeof make>,
  old?: string,
) {
  const { raw, id, ticket } = next;
  const ttl = Math.floor((ticket.until - Date.now()) / 1000);
  check(ttl > 0, 401);
  if (old) check((await cache.del("ticket:" + old)) === 1, 401);
  await cache.set("ticket:" + id, seal(JSON.stringify(ticket), id), "EX", ttl);
  res.cookie(cookie, raw, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: ttl * 1000,
  });
}
export async function principal(tx: Tx, t: Ticket, id: string) {
  check(t.uid && t.stage !== "pre", 401);
  const u = await tx.account.findUnique({ where: accountKey(t.school, t.uid) });
  check(u?.active && u.version === t.version && u.password, 401);
  if (t.stage === "full") {
    const now = new Date();
    const valid = {
      digest: id,
      uid: u.id,
      version: u.version,
      expires: { gt: now },
      idle: { gt: now },
      ...(staff(u.role) ? { mfa: true } : {}),
    };
    const session = await tx.session.findFirst({ where: valid });
    check(session, 401);
    if (session.idle.getTime() - Date.now() < 1740000) {
      const update = await tx.session.updateMany({
        where: valid,
        data: { idle: new Date(Date.now() + 1800000) },
      });
      check(update.count === 1, 401);
    }
  }
  return u;
}

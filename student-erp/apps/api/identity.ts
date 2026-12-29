import { Account } from "@prisma/client";
import { z } from "zod";
import { TOTP, Secret } from "otpauth";
import {
  accountKey,
  audit,
  digest,
  hash,
  loginSchema,
  open,
  seal,
  staff,
  Tx,
  verify,
} from "./core";
import { check, limit, make, Ticket } from "./session";
const password = z
  .string()
  .min(15)
  .max(128)
  .refine((x) => x.trim().length >= 15);
const grantSchema = z.strictObject({
  token: z.string().regex(/^[\w-]{43}$/),
  password,
});
export const publicUser = (u: Account) => ({
  id: u.id,
  role: u.role,
  active: u.active,
  version: u.version,
});
export async function identity(
  tx: Tx,
  t: Ticket,
  op: string,
  body: unknown,
  ip: string,
  current?: Account,
) {
  const school = t.school;
  async function complete(u: Account) {
    const next = make(school, "full", u);
    await tx.session.create({
      data: {
        institution_id: school,
        digest: next.id,
        uid: u.id,
        version: u.version,
        mfa: staff(u.role),
        expires: new Date(next.ticket.until),
        idle: new Date(Date.now() + 1800000),
      },
    });
    await audit(tx, school, u.handle, "sign-in");
    return {
      next,
      data: { user: publicUser(u) },
      reset: staff(u.role) ? "otp:" + school + u.id : "login:" + u.login,
    };
  }
  if (t.stage === "pre") {
    let u: Account;
    if (op === "POST /auth/login") {
      const input = z
        .strictObject({
          login: loginSchema,
          password: z.string().min(1).max(128),
        })
        .parse(body);
      const login = digest(school + ":" + input.login);
      await limit("login:" + login, 5);
      const found = await tx.account.findFirst({ where: { login } });
      const valid = await verify(input.password, found?.password);
      check(valid && found?.active, 401);
      u = found;
      // Staff with no bound factor must redeem a fresh operator-issued grant.
      check(!staff(u.role) || u.factor, 401);
    } else {
      check(op === "POST /auth/activate" || op === "POST /auth/recovery");
      const input = grantSchema.parse(body);
      await limit("grant:" + school + ip, 10);
      const kind = op.split("/").pop()!;
      const grant = await tx.grant.findFirst({
        where: {
          digest: digest(input.token),
          kind,
          expires: { gt: new Date() },
        },
        include: { account: true },
      });
      check(grant?.account.active && !grant.account.password, 401);
      await tx.grant.delete({
        where: {
          institution_id_digest: {
            institution_id: school,
            digest: grant.digest,
          },
        },
      });
      u = await tx.account.update({
        where: accountKey(school, grant.uid),
        data: { password: await hash(input.password) },
      });
      await audit(tx, school, u.handle, kind);
    }
    if (!staff(u.role)) return complete(u);
    return {
      next: make(school, "pending", u),
      data: { step: u.factor ? "verify" : "enrol" },
      reset: "login:" + u.login,
    };
  }
  check(t.stage === "pending" && current && staff(current.role), 401);
  const u = current,
    context = school + u.id;
  if (op === "POST /auth/mfa/enrol") {
    z.strictObject({}).parse(body);
    check(!u.factor);
    const seed = t.seed ?? new Secret({ size: 20 }).base32;
    await audit(tx, school, u.handle, "enrol-start");
    return {
      next: make(school, "pending", u, seed, t.until),
      data: { step: "verify", seed },
      reset: undefined,
    };
  }
  check(op === "POST /auth/mfa/verify");
  const { code } = z
    .strictObject({ code: z.string().regex(/^\d{6}$/) })
    .parse(body);
  await limit("otp:" + context, 5);
  const secret = u.factor ? open(u.factor, context) : t.seed;
  check(secret, 401);
  const now = Date.now();
  const delta = new TOTP({
    secret,
    period: 30,
    digits: 6,
    algorithm: "SHA1",
  }).validate({ token: code, window: 1, timestamp: now });
  check(delta !== null, 401);
  const counter = BigInt(Math.floor(now / 30000) + delta);
  const changed = await tx.account.updateMany({
    where: {
      id: u.id,
      counter: { lt: counter },
      version: u.version,
      factor: u.factor,
    },
    data: { counter, factor: u.factor ?? seal(secret, context) },
  });
  check(changed.count === 1, 401);
  if (!u.factor) await audit(tx, school, u.handle, "enrol-complete");
  return complete(u);
}

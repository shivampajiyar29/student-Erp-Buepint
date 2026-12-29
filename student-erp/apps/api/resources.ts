import { schoolApi } from "./school";
import { Role, Account } from "@prisma/client";
import { z } from "zod";
import {
  accountKey,
  audit,
  digest,
  issue,
  loginSchema,
  open,
  random,
  revoke,
  seal,
  staff,
  Tx,
} from "./core";
import { publicUser } from "./identity";
import { check, Refusal } from "./session";
const assignable = z.enum([
  "OFFICE_ADMIN",
  "ACCOUNTANT",
  "TEACHER",
  "STUDENT",
  "PARENT",
]);
export async function resources(tx: Tx, u: Account, op: string, body: unknown) {
  const school = u.institution_id;
  const role = (r: Role) => check(u.role === r);
  if (op === "GET /me") return { user: publicUser(u) };
  if (op === "GET /audit") {
    role("SUPER_ADMIN");
    return {
      events: await tx.audit.findMany({
        take: 100,
        orderBy: { at: "desc" },
        select: {
          actor: true,
          at: true,
          action: true,
          target: true,
          result: true,
        },
      }),
    };
  }
  if (op === "GET /users") {
    role("SUPER_ADMIN");
    return {
      accounts: await tx.account.findMany({
        select: {
          id: true,
          role: true,
          active: true,
          version: true,
          handle: true,
        },
        orderBy: { id: "asc" },
        take: 100,
      }),
    };
  }
  if (op === "POST /users") {
    role("SUPER_ADMIN");
    const input = z
      .strictObject({ role: assignable, login: loginSchema })
      .parse(body);
    const login = digest(school + ":" + input.login);
    check(!(await tx.account.findFirst({ where: { login } })), 409);
    const other = await tx.account.create({
      data: { institution_id: school, login, role: input.role },
    });
    await audit(tx, school, u.handle, "invite-" + other.role, other.handle);
    return {
      user: publicUser(other),
      token: await issue(tx, other, "activate"),
    };
  }
  if (/^PATCH \/users\/[^/]+$/.test(op)) {
    role("SUPER_ADMIN");
    const id = z.uuid().parse(op.split("/").pop());
    const input = z
      .strictObject({
        role: assignable.optional(),
        active: z.boolean().optional(),
        version: z.int().positive(),
      })
      .refine((v) => v.active !== undefined || v.role)
      .parse(body);
    const other = await tx.account.findUnique({
      where: accountKey(school, id),
    });
    check(other && other.id !== u.id && other.role !== "SUPER_ADMIN", 404);
    check(other.version === input.version, 409);
    if (input.role) check(staff(other.role) && staff(input.role));
    if (
      other.role === "OFFICE_ADMIN" &&
      (input.active === false || (input.role && input.role !== "OFFICE_ADMIN"))
    ) {
      check(
        !(await tx.privacy.count({ where: { agent: id, state: "OPEN" } })),
        409,
      );
    }
    await revoke(tx, other);
    const updated = await tx.account.update({
      where: accountKey(school, id),
      data: {
        role: input.role,
        active: input.active,
        version: { increment: 1 },
      },
    });
    await audit(
      tx,
      school,
      u.handle,
      "change-" +
        other.role +
        "-" +
        updated.role +
        "-" +
        (updated.active ? "enabled" : "disabled"),
      other.handle,
    );
    return { user: publicUser(updated) };
  }
  if (op === "GET /privacy/requests" || op === "GET /privacy/cases") {
    const cases = op.endsWith("cases");
    if (cases) role("OFFICE_ADMIN");
    const rows = await tx.privacy.findMany({
      where: cases ? { agent: u.id } : { uid: u.id },
      orderBy: { created: "desc" },
      take: 100,
    });
    return {
      requests: rows.map(({ id, kind, state, created }) => ({
        id,
        kind,
        state,
        created,
      })),
    };
  }
  if (op === "POST /privacy/requests") {
    const input = z
      .strictObject({
        kind: z.enum(["ACCESS", "CORRECTION", "ERASURE", "GRIEVANCE"]),
        detail: z.string().trim().min(1).max(1000),
      })
      .parse(body);
    const agent = await tx.account.findFirst({
      where: {
        role: "OFFICE_ADMIN",
        active: true,
        password: { not: null },
        factor: { not: null },
        id: { not: u.id },
      },
      orderBy: { id: "asc" },
    });
    check(agent, 409);
    const id = crypto.randomUUID();
    await tx.privacy.create({
      data: {
        id,
        institution_id: school,
        agent: agent.id,
        uid: u.id,
        kind: input.kind,
        detail: seal(input.detail, school + id),
      },
    });
    await audit(tx, school, u.handle, "request-created", id);
    return { id };
  }
  if (/^(GET|PATCH) \/privacy\/cases\/[^/]+$/.test(op)) {
    role("OFFICE_ADMIN");
    const id = z.uuid().parse(op.split("/").pop());
    const row = await tx.privacy.findFirst({ where: { id, agent: u.id } });
    check(row, 404);
    if (op.startsWith("GET")) {
      await audit(tx, school, u.handle, "case-view", id);
      return {
        id,
        kind: row.kind,
        state: row.state,
        detail: open(row.detail, school + id),
        requester: row.uid,
      };
    }
    const { state } = z
      .strictObject({ state: z.enum(["RESOLVED", "DECLINED"]) })
      .parse(body);
    check(row.state === "OPEN", 409);
    await tx.privacy.update({ where: accountKey(school, id), data: { state } });
    await audit(tx, school, u.handle, "case-" + state, id);
    return { state };
  }
  return schoolApi(tx, u, op, body);
}

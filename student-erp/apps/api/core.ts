import { Prisma, PrismaClient, Role, Account } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  createHmac,
  timingSafeEqual,
  argon2,
} from "node:crypto";
import { z } from "zod";
import Redis from "ioredis";
const env = process.env;
const master = Buffer.from(
  z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .parse(env.MASTER),
  "hex",
);
export const schools = new Map([
  ["lotus.localhost:8443", z.uuid().parse(env.LOTUS)],
  ["river.localhost:8443", z.uuid().parse(env.RIVER)],
]);
if (env.LOTUS === env.RIVER) throw Error("Invalid school configuration");
export const db = new PrismaClient({
  adapter: new PrismaPg({
    host: env.PG_HOST || "127.0.0.1",
    port: Number(env.PG_PORT || 55432),
    database: "postgres",
    user: "erp_app",
    password: z.string().min(24).parse(env.PG_APP),
    max: 8,
    connectionTimeoutMillis: 3000,
    statement_timeout: 5000,
  }),
});
export const cache = new Redis({
  host: env.REDIS_HOST || "127.0.0.1",
  port: Number(env.REDIS_PORT || 56379),
  password: z.string().min(24).parse(env.CACHE_PASS),
  maxRetriesPerRequest: 1,
  commandTimeout: 2000,
  connectTimeout: 2000,
  lazyConnect: true,
});
cache.on("error", () => console.error("CACHE_UNAVAILABLE"));
export type Tx = Prisma.TransactionClient;
export function within<T>(school: string, work: (tx: Tx) => Promise<T>) {
  return db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.institution_id',${z.uuid().parse(school)},true)`;
      return work(tx);
    },
    { isolationLevel: "Serializable", timeout: 10000 },
  );
}
export const random = () => randomBytes(32).toString("base64url");
export const digest = (s: string) =>
  createHmac("sha256", master).update(s).digest("hex");
const key = Buffer.from(digest("encryption-v1"), "hex");
export function seal(s: string, context: string) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(context));
  return Buffer.concat([
    iv,
    c.update(s, "utf8"),
    c.final(),
    c.getAuthTag(),
  ]).toString("base64url");
}
export function open(s: string, context: string) {
  const raw = Buffer.from(s, "base64url"),
    d = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  d.setAAD(Buffer.from(context));
  d.setAuthTag(raw.subarray(-16));
  return Buffer.concat([d.update(raw.subarray(12, -16)), d.final()]).toString();
}
export const same = (x: string, y: string) =>
  timingSafeEqual(Buffer.from(digest(x)), Buffer.from(digest(y)));
function derive(message: string, nonce: Buffer) {
  return new Promise<Buffer>((resolve, reject) =>
    argon2(
      "argon2id",
      {
        message,
        nonce,
        memory: 65536,
        passes: 3,
        parallelism: 1,
        tagLength: 32,
      },
      (err, out) => (err ? reject(err) : resolve(out)),
    ),
  );
}
export async function hash(password: string) {
  const salt = randomBytes(16);
  return [
    "argon2id",
    "v=19",
    "m=65536,t=3,p=1",
    salt.toString("base64"),
    (await derive(password, salt)).toString("base64"),
  ].join("$");
}
export async function verify(password: string, stored?: string | null) {
  const parts = stored?.split("$");
  const out = await derive(
    password,
    parts ? Buffer.from(parts[3], "base64") : randomBytes(16),
  );
  return !!parts && same(out.toString("base64"), parts[4]);
}
export const staff = (role: Role) => role !== "PARENT" && role !== "STUDENT";
export const loginSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z][a-z0-9._-]{2,39}$/);
export const accountKey = (institution_id: string, id: string) => ({
  institution_id_id: { institution_id, id },
});
export async function audit(
  tx: Tx,
  institution_id: string,
  actor: string,
  action: string,
  target?: string,
  result = "OK",
) {
  await tx.audit.create({
    data: { institution_id, actor, action, target, result },
  });
}
export async function issue(tx: Tx, u: Account, kind: "activate" | "recovery") {
  const token = random();
  await tx.grant.deleteMany({ where: { uid: u.id } });
  await tx.grant.create({
    data: {
      institution_id: u.institution_id,
      uid: u.id,
      kind,
      digest: digest(token),
      expires: new Date(Date.now() + 1800000),
    },
  });
  return token;
}
export async function revoke(tx: Tx, u: Account) {
  await tx.session.deleteMany({ where: { uid: u.id } });
  await tx.grant.deleteMany({ where: { uid: u.id } });
}

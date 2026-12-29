import {
  audit,
  db,
  digest,
  issue,
  loginSchema,
  revoke,
  schools,
  within,
  accountKey,
} from "./core";
// Run in a private terminal after separate identity verification.
export async function operator(host: string, mode: string, name: string) {
  const school = schools.get(host);
  if (!school || !["initial", "recovery"].includes(mode)) throw Error();
  const login = digest(school + ":" + loginSchema.parse(name));
  return within(school, async (tx) => {
    let u = await tx.account.findFirst({ where: { login } });
    if (mode === "initial") {
      if (await tx.account.count()) throw Error();
      u = await tx.account.create({
        data: { institution_id: school, login, role: "SUPER_ADMIN" },
      });
    } else {
      if (!u?.active) throw Error();
      await revoke(tx, u);
      await tx.account.update({
        where: accountKey(school, u.id),
        data: {
          version: { increment: 1 },
          password: null,
          factor: null,
          counter: -1,
        },
      });
    }
    await audit(tx, school, "operator", mode, u.handle);
    return issue(tx, u, mode === "initial" ? "activate" : "recovery");
  });
}
if (require.main === module) {
  if (!process.stdout.isTTY) throw Error("Private terminal required");
  operator(process.argv[2], process.argv[3], process.argv[4])
    .then((t) => console.log("Single-use code (30 min):", t))
    .catch(() => {
      console.error("Grant refused");
      process.exitCode = 1;
    })
    .finally(() => db.$disconnect());
}

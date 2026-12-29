import { Account, Role, Student, SchoolYear } from "@prisma/client";
import { z } from "zod";
import { Tx, audit, accountKey, seal, open, digest } from "./core";
import { check, Refusal } from "./session";
import { upload, download } from "./files";
const uuid = z.uuid(),
  day = z.iso.date(),
  version = z.int().positive(),
  short = z.string().trim().min(1).max(60);
const proof = z
  .string()
  .trim()
  .regex(/^[\w-]{5,64}$/);
const status = z.enum(["PRESENT", "ABSENT", "LATE", "LEAVE", "HALF_DAY"]);
const schema = z.strictObject;
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );
export const previous = (s: string) =>
  new Date(Date.parse(s) - 86400000).toISOString().slice(0, 10);
const profile = schema({
  name: short,
  dob: day.refine((d) => d < today() && d > "1900-01-01"),
  address: z.string().trim().min(2).max(300),
  phone: z.string().regex(/^[6-9]\d{9}$/),
});
const range = (d: string) => ({ start: { lte: d }, end: { gte: d } });
const inSession = (y: SchoolYear, d: string) => d >= y.start && d <= y.end;
export const notice = "Admission, school records and attendance • v1";
export async function assigned(
  tx: Tx,
  u: Account,
  section: string,
  d = today(),
  subject?: string,
) {
  const now = today();
  return (
    u.role === "TEACHER" &&
    !!(await tx.assignment.findFirst({
      where: {
        teacher: u.id,
        section,
        revoked: false,
        start: { lte: d < now ? d : now },
        end: { gte: d > now ? d : now },
        ...(subject ? { subject } : {}),
      },
    }))
  );
}
export async function scope(
  tx: Tx,
  u: Account,
  id: string,
  allowTeacher = true,
) {
  const s = await tx.student.findFirst({ where: { id } });
  check(s, 404);
  if (u.role === "OFFICE_ADMIN") return s;
  check(!s.held, 404);
  if (u.role === "STUDENT" && u.id === s.account) return s;
  if (
    u.role === "PARENT" &&
    (await tx.guardian.findFirst({
      where: { parent: u.id, student: id, active: true },
    }))
  )
    return s;
  if (allowTeacher && u.role === "TEACHER") {
    const p = await tx.placement.findFirst({
      where: { student: id, ...range(today()) },
    });
    if (p && (await assigned(tx, u, p.section))) return s;
  }
  throw new Refusal(404);
}
export function view(s: Student, u: Account) {
  const p = profile.parse(JSON.parse(open(s.profile, s.institution_id + s.id)));
  return {
    id: s.id,
    admission: s.admission,
    name: p.name,
    ...(u.role === "TEACHER" ? {} : { ...p, version: s.version, held: s.held }),
  };
}
export async function schoolApi(tx: Tx, u: Account, op: string, body: unknown) {
  const institution_id = u.institution_id,
    now = today(),
    office = u.role === "OFFICE_ADMIN",
    parent = u.role === "PARENT",
    teacher = u.role === "TEACHER";
  const key = (id: string) => accountKey(institution_id, id);
  const record = async (action: string, id: string) => {
    await audit(tx, institution_id, u.handle, action, id);
    return { id };
  };
  const active = async (id: string, role: Role) =>
    check(
      await tx.account.findFirst({ where: { id, role, active: true } }),
      404,
    );
  const [verb, url] = op.split(" "),
    [, root, raw, child, sub] = url.split("/");
  const get = verb === "GET",
    post = verb === "POST",
    patch = verb === "PATCH";
  const entity = async (id: string) => {
    const s = await tx.section.findFirst({ where: { id } });
    check(s, 404);
    const y = await tx.schoolYear.findFirstOrThrow({ where: { id: s.year } });
    return { s, y };
  };
  const seat = async (
    section: string,
    start: string,
    roll: string,
    student?: string,
  ) => {
    const { s, y } = await entity(section);
    check(inSession(y, start), 409);
    const roster = await tx.placement.findMany({
      where: {
        section,
        end: { gte: start },
        ...(student ? { student: { not: student } } : {}),
      },
    });
    check(
      roster.length < s.capacity && !roster.some((p) => p.roll === roll),
      409,
    );
    return y;
  };
  if (op === "POST /years") {
    check(office);
    const v = schema({
      label: short,
      start: day,
      end: day,
      periods: z.int().min(1).max(12),
      feeGate: z.boolean(),
      weekends: z.array(z.int().min(0).max(6)).max(6),
      holidays: z.array(day).max(366),
      correctionDays: z.int().min(0).max(365),
    }).parse(body);
    check(
      v.start < v.end &&
        !(await tx.schoolYear.count({
          where: { start: { lte: v.end }, end: { gte: v.start } },
        })),
      409,
    );
    const year = await tx.schoolYear.create({
      data: {
        institution_id,
        ...v,
        weekends: v.weekends.join(","),
        holidays: v.holidays.join(","),
      },
    });
    return record("create-year", year.id);
  }
  if (op === "GET /years") {
    check(office || parent || teacher || u.role === "STUDENT");
    return {
      years: await tx.schoolYear.findMany({
        select: {
          id: true,
          label: true,
          start: true,
          end: true,
          periods: true,
          feeGate: true,
          weekends: true,
          holidays: true,
          correctionDays: true,
        },
      }),
    };
  }
  if (op === "POST /sections") {
    check(office);
    const v = schema({
      year: uuid,
      grade: short,
      name: short,
      capacity: z.int().min(1).max(150),
    }).parse(body);
    check(await tx.schoolYear.findFirst({ where: { id: v.year } }), 404);
    return record(
      "create-section",
      (await tx.section.create({ data: { institution_id, ...v } })).id,
    );
  }
  if (op === "POST /subjects") {
    check(office);
    const v = schema({ code: short, title: short }).parse(body);
    return record(
      "create-subject",
      (await tx.subject.create({ data: { institution_id, ...v } })).id,
    );
  }
  if (op === "GET /subjects") {
    check(office || teacher);
    const ids = teacher
      ? (
          await tx.assignment.findMany({
            where: { teacher: u.id, revoked: false, ...range(now) },
          })
        ).flatMap((a) => (a.subject ? [a.subject] : []))
      : undefined;
    return {
      subjects: await tx.subject.findMany({
        where: { id: { in: ids } },
        select: { id: true, code: true, title: true },
      }),
    };
  }
  if (op === "GET /sections") {
    check(office || teacher || parent || u.role === "STUDENT");
    let ids: string[] | undefined;
    if (teacher)
      ids = (
        await tx.assignment.findMany({
          where: { teacher: u.id, revoked: false, ...range(now) },
        })
      ).map((a) => a.section);
    else if (!office) {
      const linked = parent
        ? (
            await tx.guardian.findMany({
              where: { parent: u.id, active: true },
            })
          ).map((a) => a.student)
        : undefined;
      const children = await tx.student.findMany({
        where: {
          held: false,
          ...(parent ? { id: { in: linked } } : { account: u.id }),
        },
      });
      ids = (
        await tx.placement.findMany({
          where: { student: { in: children.map((c) => c.id) }, ...range(now) },
        })
      ).map((p) => p.section);
    }
    return {
      sections: await tx.section.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          year: true,
          grade: true,
          name: true,
          capacity: office,
        },
      }),
    };
  }
  if (root === "sections" && child === "assignments" && !sub) {
    check(office);
    const section = uuid.parse(raw),
      { y } = await entity(section);
    if (get)
      return {
        assignments: await tx.assignment.findMany({
          where: { section },
          omit: { institution_id: true },
        }),
      };
    if (patch) {
      const { id } = schema({ id: uuid }).parse(body);
      check(
        (
          await tx.assignment.updateMany({
            where: { id, section, revoked: false },
            data: { revoked: true },
          })
        ).count,
        404,
      );
      return record("revoke-assignment", id);
    }
    check(post);
    const v = schema({
      teacher: uuid,
      subject: uuid.optional(),
      start: day,
      end: day,
    }).parse(body);
    await active(v.teacher, "TEACHER");
    if (v.subject)
      check(await tx.subject.findFirst({ where: { id: v.subject } }), 404);
    check(
      inSession(y, v.start) && inSession(y, v.end) && v.start <= v.end,
      409,
    );
    return record(
      "assign-teacher",
      (
        await tx.assignment.create({
          data: { institution_id, ...v, section, revoked: false },
        })
      ).id,
    );
  }
  if (op === "POST /applications") {
    check(parent);
    const { year } = schema({ year: uuid }).parse(body);
    check(
      await tx.schoolYear.findFirst({ where: { id: year, end: { gte: now } } }),
      404,
    );
    return record(
      "application-open",
      (
        await tx.application.create({
          data: {
            institution_id,
            parent: u.id,
            year,
            status: "VERIFY",
            version: 1,
            granted: false,
          },
        })
      ).id,
    );
  }
  if (op === "GET /applications" || op === "GET /intake") {
    check(root === "intake" ? office : parent);
    const rows = await tx.application.findMany({
      where: office ? {} : { parent: u.id },
      orderBy: { created: "desc" },
      select: {
        id: true,
        status: true,
        version: true,
        year: true,
        granted: true,
        section: true,
        reason: true,
      },
    });
    return { applications: rows, notice };
  }
  if (root === "applications" && raw) {
    check(office || parent);
    const id = uuid.parse(raw),
      app = await tx.application.findFirst({
        where: { id, ...(office ? {} : { parent: u.id }) },
      });
    check(app, 404);
    const update = async (data: object, action: string) => {
      await tx.application.update({
        where: key(id),
        data: { ...data, version: { increment: 1 } },
      });
      return record(action, id);
    };
    if (parent && app.status === "ENROLLED") {
      const s = await tx.student.findFirstOrThrow({
        where: { application: id },
      });
      await scope(tx, u, s.id);
    }
    if (get && !child) {
      const details =
        app.profile && app.granted
          ? JSON.parse(open(app.profile, institution_id + id))
          : null;
      const files = app.granted
        ? await tx.evidence.findMany({
            where: { application: id },
            select: { id: true, mime: true, size: true },
          })
        : [];
      const consents = await tx.consent.findMany({
        where: { application: id },
        select: { decision: true, notice: true, created: true, language: true },
      });
      await record("application-read", id);
      return {
        id,
        status: app.status,
        year: app.year,
        section: app.section,
        version: app.version,
        granted: app.granted,
        reason: app.reason,
        details,
        files,
        consents,
        notice,
      };
    }
    if (child === "verify-parent" && post) {
      check(office && app.status === "VERIFY");
      const v = schema({
        proof,
        adult: z.literal(true),
        authority: z.literal(true),
        version,
      }).parse(body);
      check(v.version === app.version, 409);
      return update(
        {
          proof: digest(institution_id + v.proof),
          verifier: u.id,
          status: "CONSENT",
        },
        "authority-verified",
      );
    }
    if (child === "consents" && post) {
      check(parent && app.proof);
      const v = schema({
        decision: z.enum(["GRANT", "WITHDRAW"]),
        language: z.enum(["en", "hi"]),
        notice: z.literal(notice),
        version,
      }).parse(body);
      const grant = v.decision === "GRANT";
      check(
        v.version === app.version &&
          (grant ? app.status === "CONSENT" : app.granted),
        409,
      );
      await tx.consent.create({
        data: {
          institution_id,
          application: id,
          parent: u.id,
          proof: app.proof,
          purpose: "SCHOOL_OPERATIONS",
          decision: v.decision,
          notice,
          language: v.language,
        },
      });
      if (!grant) {
        await tx.student.updateMany({
          where: { application: id },
          data: { held: true, version: { increment: 1 } },
        });
      }
      return update(
        { granted: grant, status: grant ? "DRAFT" : "WITHDRAWN" },
        "consent-" + v.decision,
      );
    }
    check(app.granted, 409);
    const editable = ["DRAFT", "RETURNED"].includes(app.status);

    if (child === "files") {
      if (get && sub) {
        await record("document-read", sub);
        return download(tx, institution_id, uuid.parse(sub), id);
      }
      check(post && editable && !sub);
      const out = await upload(tx, institution_id, u.id, id, body);
      return record("document-scanned", out.id);
    }
    if (patch && !child) {
      check(parent && editable);
      const v = schema({ profile, version }).parse(body);
      check(v.version === app.version, 409);
      return update(
        { profile: seal(JSON.stringify(v.profile), institution_id + id) },
        "application-edit",
      );
    }
    if (child === "submit" && post) {
      check(parent && editable && app.profile);
      check(schema({ version }).parse(body).version === app.version, 409);
      return update(
        { status: "SUBMITTED", reason: null },
        "application-submitted",
      );
    }
    if (child === "decision" && post) {
      check(office && app.status === "SUBMITTED");
      const v = schema({
        decision: z.enum(["RETURNED", "REJECTED", "APPROVED"]),
        section: uuid.optional(),
        reason: z
          .enum(["DOCUMENTS", "DETAILS", "CAPACITY", "INELIGIBLE"])
          .optional(),
        version,
      }).parse(body);
      check(v.version === app.version, 409);
      if (v.decision === "APPROVED") {
        const { s } = await entity(uuid.parse(v.section));
        check(s.year === app.year, 409);
        const count = await tx.application.count({
          where: { section: s.id, status: "APPROVED" },
        });
        check(
          count +
            (await tx.placement.count({
              where: { section: s.id, end: { gte: now } },
            })) <
            s.capacity,
          409,
        );
      } else check(v.reason, 400);
      return update(
        {
          section: v.section ?? null,
          status: v.decision,
          reason: v.reason ?? null,
        },
        "application-" + v.decision,
      );
    }
    if (child === "enrol" && post) {
      check(
        office &&
          app.status === "APPROVED" &&
          app.section &&
          app.profile &&
          app.proof,
      );
      const v = schema({
        account: uuid,
        roll: short,
        admission: short,
        start: day,
        version,
      }).parse(body);
      check(v.version === app.version, 409);
      await active(v.account, "STUDENT");
      const year = await seat(app.section, v.start, v.roll);
      check(!year.feeGate, 409);
      const student = crypto.randomUUID();
      await tx.student.create({
        data: {
          id: student,
          institution_id,
          account: v.account,
          application: id,
          admission: v.admission,
          profile: seal(
            open(app.profile, institution_id + id),
            institution_id + student,
          ),
          version: 1,
          held: false,
        },
      });
      await tx.guardian.create({
        data: {
          institution_id,
          student,
          parent: app.parent,
          verifier: app.verifier!,
          proof: app.proof,
          active: true,
        },
      });
      await tx.placement.create({
        data: {
          institution_id,
          student,
          section: app.section,
          roll: v.roll,
          start: v.start,
          end: year.end,
        },
      });
      await update({ status: "ENROLLED" }, "application-enrolled");
      return record("student-created", student);
    }
  }
  if (op === "GET /students") {
    check(office || teacher || parent || u.role === "STUDENT");
    let ids: string[] | undefined;
    if (teacher) {
      const sections = (
        await tx.assignment.findMany({
          where: { teacher: u.id, revoked: false, ...range(now) },
        })
      ).map((a) => a.section);
      ids = (
        await tx.placement.findMany({
          where: { section: { in: sections }, ...range(now) },
        })
      ).map((p) => p.student);
    }
    if (parent)
      ids = (
        await tx.guardian.findMany({ where: { parent: u.id, active: true } })
      ).map((a) => a.student);
    const rows = await tx.student.findMany({
      where: {
        id: { in: ids },
        account: u.role === "STUDENT" ? u.id : undefined,
        held: office ? undefined : false,
      },
      orderBy: { admission: "asc" },
    });
    return {
      students: rows.map((s) => ({
        id: s.id,
        name: s.held ? "Privacy hold" : view(s, u).name,
        admission: s.admission,
        held: s.held,
      })),
    };
  }
  if (root === "students" && raw) {
    const id = uuid.parse(raw),
      s = await scope(tx, u, id);
    check(!s.held, 409);
    const placements = await tx.placement.findMany({
      where: { student: id },
      omit: { institution_id: true },
    });
    if (get && !child) {
      await record("student-view", id);
      return {
        ...view(s, u),
        placements: teacher
          ? placements.filter((p) => p.start <= now && p.end >= now)
          : placements,
        guardians: office
          ? await tx.guardian.findMany({
              where: { student: id, active: true },
              select: { parent: true },
            })
          : undefined,
      };
    }
    if (patch && !child) {
      check(office);
      const v = schema({ version, profile }).parse(body);
      check(s.version === v.version, 409);
      await tx.student.update({
        where: key(id),
        data: {
          profile: seal(JSON.stringify(v.profile), institution_id + id),
          version: { increment: 1 },
        },
      });
      return record("student-correction", id);
    }
    if (child === "guardians" && sub) {
      check(office);
      const guardian = uuid.parse(sub);
      if (post) {
        await active(guardian, "PARENT");
        const v = schema({
          proof,
          authority: z.literal(true),
          adult: z.literal(true),
        }).parse(body);
        const data = {
          active: true,
          proof: digest(institution_id + v.proof),
          verifier: u.id,
        };
        await tx.guardian.upsert({
          where: {
            institution_id_student_parent: {
              institution_id,
              student: id,
              parent: guardian,
            },
          },
          create: { institution_id, student: id, parent: guardian, ...data },
          update: data,
        });
      } else {
        check(verb === "DELETE");
        schema({}).parse(body);
        check(
          (
            await tx.guardian.updateMany({
              where: { student: id, parent: guardian, active: true },
              data: { active: false },
            })
          ).count,
          404,
        );
      }
      return record(post ? "guardian-added" : "guardian-revoked", id);
    }
    if (child === "attendance" && get) {
      const rows = await tx.attendance.findMany({
        where: { placement: { in: placements.map((p) => p.id) } },
        orderBy: [{ day: "desc" }, { slot: "asc" }],
        select: {
          id: true,
          day: true,
          slot: true,
          status: true,
          version: true,
          placement: true,
        },
      });
      if (!teacher) return { rows };
      const current = placements.find((p) => p.start <= now && p.end >= now);
      check(current, 404);
      const tasks = await tx.assignment.findMany({
        where: {
          teacher: u.id,
          section: current.section,
          revoked: false,
          ...range(now),
        },
      });
      return {
        rows: rows.filter(
          (r) =>
            r.placement === current.id &&
            tasks.some((t) => r.day >= t.start && r.day <= t.end),
        ),
      };
    }
  }
  if (root === "sections" && child === "enrolments" && post) {
    check(office);
    const section = uuid.parse(raw),
      v = schema({ student: uuid, roll: short, start: day }).parse(body);
    check(v.start >= now, 409);
    const s = await scope(tx, u, v.student);
    check(!s.held, 409);
    const y = await seat(section, v.start, v.roll, s.id);
    const reserved = await tx.application.count({
      where: { section, status: "APPROVED" },
    });
    const occupied = await tx.placement.count({
      where: { section, end: { gte: v.start }, student: { not: s.id } },
    });
    check(occupied + reserved < (await entity(section)).s.capacity, 409);
    const prior = await tx.placement.findFirst({
      where: { student: s.id, end: { gte: v.start } },
    });
    if (prior) {
      check(
        prior.start < v.start &&
          !(await tx.attendance.count({
            where: { placement: prior.id, day: { gte: v.start } },
          })),
        409,
      );
      await tx.placement.update({
        where: key(prior.id),
        data: { end: previous(v.start) },
      });
    }
    await tx.placement.create({
      data: {
        institution_id,
        student: s.id,
        section,
        start: v.start,
        roll: v.roll,
        end: y.end,
      },
    });
    return record("student-placed", s.id);
  }
  if (root === "sections" && child === "attendance") {
    const section = uuid.parse(raw);
    check(teacher || office);
    const input = schema({
      day,
      slot: z.int().min(1).max(12),
      rows: z
        .array(schema({ placement: uuid, status }))
        .min(1)
        .max(150)
        .optional(),
    }).parse(body);
    const d = input.day;
    check(office || (await assigned(tx, u, section, d)), 404);
    const { y } = await entity(section);
    check(
      inSession(y, d) &&
        d <= now &&
        input.slot <= y.periods &&
        !y.holidays.split(",").includes(d) &&
        !y.weekends.split(",").includes(String(new Date(d).getUTCDay())),
      409,
    );
    const placements = await tx.placement.findMany({
      where: { section, ...range(d) },
      orderBy: { roll: "asc" },
    });
    const children = await tx.student.findMany({
      where: { id: { in: placements.map((p) => p.student) }, held: false },
    });
    const allowed = placements.filter((p) =>
      children.some((c) => c.id === p.student),
    );
    const prior = await tx.attendance.findMany({
      where: {
        placement: { in: allowed.map((p) => p.id) },
        day: d,
        slot: input.slot,
      },
    });
    if (post && sub === "roster") {
      check(!input.rows, 400);
      return {
        rows: allowed.map((p) => {
          const a = prior.find((x) => x.placement === p.id);
          return {
            placement: p.id,
            roll: p.roll,
            name: view(
              children.find((s) => s.id === p.student)!,
              u,
            ).name,
            id: a?.id,
            status: a?.status,
            version: a?.version,
          };
        }),
      };
    }
    check(teacher && verb === "PUT" && !sub);
    const rows = input.rows;
    check(
      rows &&
        rows.length === allowed.length &&
        allowed.every((p) => rows.some((r) => r.placement === p.id)),
      400,
    );
    check(!prior.length, 409);
    await tx.attendance.createMany({
      data: rows.map((r) => ({
        ...r,
        institution_id,
        day: d,
        slot: input.slot,
        actor: u.id,
        version: 1,
      })),
    });
    await record("attendance-final", section);
    return { count: rows.length };
  }
  if (root === "attendance" && patch) {
    check(office);
    const id = uuid.parse(raw),
      v = schema({
        version,
        status,
        reason: z.enum(["DATA_ENTRY", "APPROVED_LEAVE", "LATE_CONFIRMATION"]),
      }).parse(body);
    const row = await tx.attendance.findFirst({ where: { id } });
    check(row, 404);
    const p = await tx.placement.findFirstOrThrow({
      where: { id: row.placement },
    });
    check(!(await scope(tx, u, p.student)).held, 409);
    const { y } = await entity(p.section);
    check(
      row.status !== v.status &&
        row.version === v.version &&
        Date.parse(now) - Date.parse(row.day) <= y.correctionDays * 86400000,
      409,
    );
    await tx.attendance.update({
      where: key(id),
      data: { status: v.status, version: { increment: 1 } },
    });
    await tx.correction.create({
      data: {
        institution_id,
        attendance: id,
        actor: u.id,
        prior: row.status,
        revised: v.status,
        reason: v.reason,
      },
    });
    return record("attendance-correction", id);
  }
  throw new Refusal(404);
}

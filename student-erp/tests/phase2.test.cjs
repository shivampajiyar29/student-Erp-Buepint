const { test, before, after } = require("node:test");
const {
  fake,
  now,
  a,
  b,
  offset,
  start,
  stop,
  assert,
  within,
} = require("./support.cjs");
const sharp = require("sharp");
const { notice } = require("../dist/school");
let o,
  p,
  t,
  x,
  child,
  other,
  stranger,
  river,
  year,
  section,
  otherSection,
  app,
  student,
  placement,
  doc,
  assignment,
  att;
const profile = {
  name: "Demo Learner",
  dob: "2015-06-12",
  phone: "9000000000",
  address: "Fictional Lane",
};
const verify = { proof: "FAKE-REF", authority: true, adult: true };
const consent = { decision: "GRANT", language: "en", notice };
const startDay = offset(-10),
  end = offset(90);
before(async () => {
  await start();
  [o, p, t, x, child, other, stranger, river] = await Promise.all(
    [
      "OFFICE_ADMIN",
      "PARENT",
      "TEACHER",
      "TEACHER",
      "STUDENT",
      "PARENT",
      "STUDENT",
    ]
      .map((r) => fake(r))
      .concat(fake("OFFICE_ADMIN", "river")),
  );
});
after(stop);
test("office creates calendar, subjects, sections and revocable teaching duty", async () => {
  const data = {
    label: "Demo year",
    start: startDay,
    end,
    periods: 6,
    feeGate: false,
    holidays: [offset(-2)],
    weekends: [],
    correctionDays: 7,
  };
  await t.call("years", data, 403);
  year = (await o.call("years", data)).id;
  await o.call("years", data, 409);
  const config = { year, grade: "VI", name: "A", capacity: 1 };
  section = (await o.call("sections", config)).id;
  otherSection = (await o.call("sections", { ...config, name: "B" })).id;
  const subject = (await o.call("subjects", { code: "SCI", title: "Science" }))
    .id;
  assignment = (
    await o.call("sections/" + section + "/assignments", {
      teacher: t.id,
      subject,
      start: startDay,
      end,
    })
  ).id;
  assert.equal((await t.call("sections")).sections.length, 1);
  assert.equal((await x.call("subjects")).subjects.length, 0);
  await river.call("sections", config, 404);
});
test("no child record before proof and consent, no wrong parent or tenant access", async () => {
  app = "applications/" + (await p.call("applications", { year })).id;
  await p.call(app, { profile, version: 1 }, 409, "PATCH");
  await p.call(app + "/consents", { ...consent, version: 1 }, 403);
  await other.call(app, null, 404);
  await river.call(app, null, 404);
  await o.call(
    app + "/verify-parent",
    { ...verify, adult: false, version: 1 },
    400,
  );
  await o.call(app + "/verify-parent", { ...verify, version: 1 });
  await p.call(app + "/consents", { ...consent, version: 2 });
  await p.call(app, { profile, version: 3 }, 200, "PATCH");
  await p.call(app, { profile, version: 3 }, 409, "PATCH");
});
test("ClamAV stream, private encrypted S3 document round trip and file scope", async () => {
  const png = await sharp({
    create: { width: 3, height: 3, channels: 3, background: "blue" },
  })
    .png()
    .toBuffer();
  const data = {
    name: "proof.png",
    mime: "image/png",
    data: png.toString("base64"),
  };
  await p.call(app + "/files", { ...data, name: "wrong.pdf" }, 422);
  await p.call(
    app + "/files",
    { ...data, data: Buffer.alloc(5242881).toString("base64") },
    413,
  );
  await p.call(
    app + "/files",
    {
      ...data,
      data: Buffer.concat([png, Buffer.from("VIDYA_UNSAFE_FIXTURE")]).toString(
        "base64",
      ),
    },
    422,
  );
  doc = app + "/files/" + (await p.call(app + "/files", data)).id;
  assert.equal((await o.call(doc)).data, data.data);
  await other.call(doc, null, 404);
  await river.call(doc, null, 404);
  await t.call(doc, null, 403);
});
test("return, resubmit, approve and allocate one unique seat and student login", async () => {
  await p.call(app + "/submit", { version: 4 });
  await o.call(app + "/decision", {
    decision: "RETURNED",
    reason: "DETAILS",
    version: 5,
  });
  await p.call(app, { profile, version: 6 }, 200, "PATCH");
  await p.call(app + "/submit", { version: 7 });
  await o.call(app + "/decision", {
    decision: "APPROVED",
    version: 8,
    section,
  });
  const input = {
    account: child.id,
    admission: "A-001",
    roll: "01",
    version: 9,
    start: startDay,
  };
  await o.call(app + "/enrol", { ...input, account: t.id }, 404);
  student = (await o.call(app + "/enrol", input)).id;
  await o.call(app + "/enrol", input, 403);
  placement = (await child.call("students/" + student)).placements[0].id;
  assert.equal((await p.call("students")).students.length, 1);
  assert.equal(
    (
      await within(a, (tx) => tx.student.findFirst({ where: { id: student } }))
    ).profile.includes(profile.name),
    false,
  );
});
test("student and parent isolation, teacher minimal projection, corrections and guardian revocation", async () => {
  const path = "students/" + student;
  for (const c of [x, other, stranger, river]) {
    await c.call(path, null, 404);
    await c.call(path, { profile, version: 1 }, 404, "PATCH");
  }
  assert.equal((await t.call(path)).phone, undefined);
  await p.call(path, { profile, version: 1 }, 403, "PATCH");
  await o.call(path, { profile, version: 1 }, 200, "PATCH");
  await o.call(path + "/guardians/" + other.id, verify);
  await other.call(path);
  await o.call(path + "/guardians/" + other.id, {}, 200, "DELETE");
  await other.call(path, null, 404);
});
test("period attendance prevents mixed batches, holidays, future records and wrong classes", async () => {
  const path = "sections/" + section + "/attendance",
    body = { day: now, slot: 2, rows: [{ placement, status: "ABSENT" }] };
  await x.call(path, body, 404, "PUT");
  await t.call("sections/" + otherSection + "/attendance", body, 404, "PUT");
  for (const day of [offset(-2), offset(1)])
    await t.call(path, { ...body, day }, 409, "PUT");
  await t.call(path, { ...body, slot: 7 }, 409, "PUT");
  await t.call(
    path,
    {
      ...body,
      rows: [...body.rows, { placement: crypto.randomUUID(), status: "LATE" }],
    },
    400,
    "PUT",
  );
  assert.equal(
    (await child.call("students/" + student + "/attendance")).rows.length,
    0,
  );
  await t.call(path, body, 200, "PUT");
  await t.call(path, body, 409, "PUT");
  att = (await p.call("students/" + student + "/attendance")).rows[0].id;
});
test("audited attendance correction, stale writes, revocation and class history", async () => {
  const change = { version: 1, status: "LATE", reason: "LATE_CONFIRMATION" };
  await t.call("attendance/" + att, change, 403, "PATCH");
  await river.call("attendance/" + att, change, 404, "PATCH");
  await o.call("attendance/" + att, change, 200, "PATCH");
  await o.call("attendance/" + att, change, 409, "PATCH");
  assert.equal(
    (await child.call("students/" + student + "/attendance")).rows[0].status,
    "LATE",
  );
  await o.call(
    "sections/" + section + "/assignments",
    { id: assignment },
    200,
    "PATCH",
  );
  await t.call("students/" + student, null, 404);
  await o.call("sections/" + otherSection + "/enrolments", {
    student,
    roll: "02",
    start: offset(1),
  });
  assert.equal((await p.call("students/" + student)).placements.length, 2);
});
test("withdrawal appends history and blocks attendance and evidence reads", async () => {
  await p.call(app + "/consents", {
    ...consent,
    decision: "WITHDRAW",
    version: 10,
  });
  assert.equal((await p.call(app)).consents.length, 2);
  await p.call(doc, null, 409);
  await child.call("students/" + student, null, 404);
  await p.call("students/" + student + "/attendance", null, 404);
  await assert.rejects(within(a, (tx) => tx.consent.deleteMany()));
});
test("daily mode accepts slot 1 only and zero student register is not writable", async () => {
  const y = (
    await river.call("years", {
      label: "Daily",
      start: startDay,
      end,
      periods: 1,
      feeGate: true,
      weekends: [],
      holidays: [],
      correctionDays: 0,
    })
  ).id;
  const sec = (
    await river.call("sections", {
      year: y,
      grade: "V",
      name: "C",
      capacity: 25,
    })
  ).id;
  const path = "sections/" + sec + "/attendance/roster";
  assert.deepEqual((await river.call(path, { day: now, slot: 1 })).rows, []);
  await river.call(path, { day: now, slot: 2 }, 409);
  await o.call(path, { day: now, slot: 1 }, 404);
});
test("mobile office portal opens calendar, admission queue and attendance register", async () => {
  const browser = await require("playwright-core").chromium.launch({
    executablePath: process.env.CHROME,
    args: [
      "--disable-dev-shm-usage",
      "--no-proxy-server",
      "--host-resolver-rules=MAP lotus.localhost 127.0.0.1",
    ],
  });
  try {
    const page = await browser.newPage({
      ignoreHTTPSErrors: true,
      viewport: { width: 360, height: 760 },
      isMobile: true,
    });
    page.setDefaultTimeout(6500);
    await page
      .context()
      .addCookies([
        {
          name: "__Host-erp",
          value: o.cookie.split("=")[1],
          url: "https://lotus.localhost:8443/",
          secure: true,
          httpOnly: true,
          sameSite: "Lax",
        },
      ]);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.name));
    await page.goto("https://lotus.localhost:8443/");
    for (const [tab, text] of [
      ["Classes", "New academic year"],
      ["Admission", "WITHDRAWN"],
      ["Attendance", "Open register"],
    ]) {
      await page.getByRole("button", { name: tab, exact: true }).click();
      await page.getByText(text, { exact: false }).first().waitFor();
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

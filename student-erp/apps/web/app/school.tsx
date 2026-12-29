"use client";
import { useState, useEffect, ReactNode } from "react";
export type Item = Record<string, any>;
export type Props = {
  role: string;
  api: (path: string, body?: unknown, method?: string) => Promise<any>;
  run: (fn: () => Promise<void>) => Promise<void>;
  tab: string;
  hi: boolean;
};
export const dateNow = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );
export function Form({
  title,
  children,
  save,
}: {
  title: string;
  children?: ReactNode;
  save: (v: Item) => void;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const values: Item = {};
        for (const [k, v] of new FormData(e.currentTarget)) values[k] = v;
        save(values);
      }}
    >
      {children}
      <button>{title}</button>
    </form>
  );
}
export function Field({
  k,
  label = k,
  type = "text",
  value,
  options,
  optional = false,
}: {
  k: string;
  label?: string;
  type?: string;
  value?: any;
  options?: (string | [string, string])[];
  optional?: boolean;
}) {
  return (
    <label>
      {label}
      {options ? (
        <select name={k} defaultValue={value} required={!optional}>
          <option value="">Select…</option>
          {options.map((o) =>
            typeof o === "string" ? (
              <option key={o}>{o}</option>
            ) : (
              <option key={o[0]} value={o[0]}>
                {o[1]}
              </option>
            ),
          )}
        </select>
      ) : (
        <input type={type} name={k} defaultValue={value} required={!optional} />
      )}
    </label>
  );
}
export function saveFile(data: string, mime: string, name: string) {
  const url = URL.createObjectURL(
    new Blob([Uint8Array.from(atob(data), (x) => x.charCodeAt(0))], {
      type: mime,
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const profile = (v?: Item) => (
  <>
    <Field k="name" label="Student name" value={v?.name} />
    <Field k="dob" label="Date of birth" type="date" value={v?.dob} />
    <Field k="address" label="Address" value={v?.address} />
    <Field k="phone" label="Guardian phone · 10 digits" value={v?.phone} />
  </>
);
const proof = (
  <>
    <Field k="proof" label="Verification reference · no ID number" />
    <label>
      <input type="checkbox" required /> Adult identity and authority verified
      independently
    </label>
  </>
);
const states = ["PRESENT", "ABSENT", "LATE", "LEAVE", "HALF_DAY"];
export default function School({ role, api, run, tab, hi }: Props) {
  const office = role === "OFFICE_ADMIN",
    parent = role === "PARENT",
    teacher = role === "TEACHER";
  const [years, Y] = useState<Item[]>([]),
    [sections, C] = useState<Item[]>([]),
    [subjects, H] = useState<Item[]>([]),
    [rows, R] = useState<Item[]>([]),
    [detail, D] = useState<Item>(),
    [note, N] = useState(""),
    [roster, L] = useState<Item>(),
    [selected, S] = useState("");
  const intake = tab === "Admission",
    classes = tab === "Classes",
    students = tab === "Students";
  const base = intake ? "applications/" : "students/";
  async function show(id: string) {
    D(undefined);
    S(id);
    if (classes) {
      D(await api("sections/" + id + "/assignments"));
      return;
    }
    const d = await api(base + id);
    if (students) d.history = (await api(base + id + "/attendance")).rows;
    D(d);
  }
  async function refresh(id = "") {
    D(undefined);
    S("");
    L(undefined);
    Y((await api("years")).years);
    C((await api("sections")).sections);
    if (classes) H((await api("subjects")).subjects);
    if (intake) R((await api(office ? "intake" : "applications")).applications);
    if (students) R((await api("students")).students);
    if (id) await show(id);
  }
  useEffect(() => {
    void run(() => refresh());
  }, []);
  const act = (path: string, data: Item, method = "POST", id = "") =>
    run(async () => {
      N("");
      const r = await api(path, data, method);
      await refresh(id);
      N("Saved · " + (r.id || r.count || ""));
    });
  const yearOptions = years.map((y) => [y.id, y.label] as [string, string]);
  const sectionOptions = (year?: string) =>
    sections
      .filter((s) => !year || s.year === year)
      .map(
        (s) =>
          [
            s.id,
            s.grade +
              " / " +
              s.name +
              " · " +
              years.find((y) => y.id === s.year)?.label,
          ] as [string, string],
      );
  const choose = (
    <Field k="section" label="Class / section" options={sectionOptions()} />
  );
  const d = detail,
    path = base + selected;
  const edit = parent && ["DRAFT", "RETURNED"].includes(d?.status);
  return (
    <div className="school">
      <h2>{tab}</h2>
      <button className="link" onClick={() => run(() => refresh())}>
        Refresh
      </button>
      {note && <p role="status">{note}</p>}
      {classes && (
        <>
          <details>
            <summary>New academic year</summary>
            <Form
              title="Create calendar"
              save={(v) =>
                act("years", {
                  ...v,
                  periods: +v.periods,
                  feeGate: v.feeGate === "Required",
                  weekends: v.weekends ? v.weekends.split(",").map(Number) : [],
                  holidays: v.holidays
                    ? v.holidays.split(",").map((s: string) => s.trim())
                    : [],
                  correctionDays: +v.correctionDays,
                })
              }
            >
              <Field k="label" label="Year label" />
              <Field k="start" type="date" />
              <Field k="end" type="date" />
              <Field
                k="periods"
                type="number"
                label="1 for daily or 2–12 periods"
              />
              <Field
                k="weekends"
                label="Weekly closures · Sun 0 to Sat 6, comma separated"
                optional
              />
              <Field
                k="holidays"
                label="Holidays · YYYY-MM-DD, comma separated"
                optional
              />
              <Field
                k="correctionDays"
                type="number"
                label="Correction window in days"
              />
              <Field
                k="feeGate"
                label="Admission fee clearance"
                options={["Required", "Optional"]}
              />
            </Form>
          </details>
          <details>
            <summary>Add class / section</summary>
            <Form
              title="Add class"
              save={(v) => act("sections", { ...v, capacity: +v.capacity })}
            >
              <Field k="year" options={yearOptions} />
              <Field k="grade" />
              <Field k="name" label="Section name" />
              <Field k="capacity" type="number" />
            </Form>
          </details>
          <details>
            <summary>Add subject</summary>
            <Form title="Save subject" save={(v) => act("subjects", v)}>
              <Field k="code" />
              <Field k="title" />
            </Form>
          </details>
          {sectionOptions().map(([id, title]) => (
            <button
              key={id}
              className="link"
              onClick={() => run(() => show(id))}
            >
              {title}
            </button>
          ))}
          {d && (
            <article key={selected}>
              Section ID <code>{selected}</code>
              {d.assignments
                .filter((a: Item) => !a.revoked)
                .map((a: Item) => (
                  <article key={a.id}>
                    {a.teacher} · {a.start} – {a.end}
                    <button
                      className="link"
                      onClick={() =>
                        act(
                          "sections/" + selected + "/assignments",
                          { id: a.id },
                          "PATCH",
                          selected,
                        )
                      }
                    >
                      Revoke
                    </button>
                  </article>
                ))}
              <Form
                title="Assign teacher"
                save={(v) =>
                  act(
                    "sections/" + selected + "/assignments",
                    { ...v, subject: v.subject || undefined },
                    "POST",
                    selected,
                  )
                }
              >
                <Field k="teacher" label="Teacher account ID" />
                <Field
                  k="subject"
                  optional
                  options={subjects.map((s) => [s.id, s.title])}
                />
                <Field k="start" type="date" />
                <Field k="end" type="date" />
              </Form>
            </article>
          )}
        </>
      )}
      {intake && parent && (
        <Form title="Start application" save={(v) => act("applications", v)}>
          <Field k="year" options={yearOptions} />
        </Form>
      )}
      {(students || intake) && (
        <>
          {!rows.length && <p>No records available.</p>}
          {rows.map((x) => (
            <article key={x.id}>
              <button
                disabled={x.held}
                className="link"
                onClick={() => run(() => show(x.id))}
              >
                {intake
                  ? x.status + " · " + x.id.slice(0, 8)
                  : x.admission + " · " + x.name}
              </button>
            </article>
          ))}
        </>
      )}
      {d && intake && (
        <article key={selected + d.version}>
          <b>{d.status}</b> {d.reason}
          <code>{selected}</code>
          {d.status === "VERIFY" &&
            (office ? (
              <Form
                title="Verify parent"
                save={(v) =>
                  act(
                    path + "/verify-parent",
                    { ...v, version: d.version, adult: true, authority: true },
                    "POST",
                    selected,
                  )
                }
              >
                {proof}
              </Form>
            ) : (
              <p>Contact the school for adult and guardian verification.</p>
            ))}
          {parent && (d.status === "CONSENT" || d.granted) && (
            <details open={!d.granted}>
              <summary>Parent consent · v1</summary>
              <p>
                {hi
                  ? "स्कूल प्रवेश, रिकॉर्ड और हाज़िरी के लिए नाम, जन्मतिथि, संपर्क व दस्तावेज़ उपयोग करेगा। सहमति वापस लेने पर आगे का उपयोग रुकेगा। डेटा अनुरोध के लिए Privacy खोलें।"
                  : "The school uses name, birth date, contact details and documents for admission, school records and attendance. Withdrawal pauses processing. Request access, corrections or erasure under Privacy. Contact the school office for grievances."}
              </p>
              <button
                onClick={() => {
                  if (
                    confirm(
                      d.granted
                        ? "Withdraw consent and pause access?"
                        : "I am the verified guardian and agree to this use.",
                    )
                  )
                    act(
                      path + "/consents",
                      {
                        version: d.version,
                        decision: d.granted ? "WITHDRAW" : "GRANT",
                        notice: d.notice,
                        language: hi ? "hi" : "en",
                      },
                      "POST",
                      selected,
                    );
                }}
              >
                {d.granted ? "Withdraw consent" : "Give consent"}
              </button>
            </details>
          )}
          {d.consents.map((c: Item) => (
            <p key={c.created}>
              {c.decision} · {c.created}
            </p>
          ))}
          {edit ? (
            <Form
              title="Save details"
              save={(v) =>
                act(path, { profile: v, version: d.version }, "PATCH", selected)
              }
            >
              {profile(d.details)}
            </Form>
          ) : (
            d.details && <p>{Object.values(d.details).join(" · ")}</p>
          )}
          {edit && (
            <Form
              title="Upload document"
              save={(v) =>
                run(async () => {
                  const file = v.file as File;
                  if (file.size > 5242880) throw Error("413");
                  const data = await new Promise<string>((ok, fail) => {
                    const r = new FileReader();
                    r.onload = () => ok(String(r.result).split(",")[1]);
                    r.onerror = fail;
                    r.readAsDataURL(file);
                  });
                  await api(path + "/files", {
                    name: file.name,
                    mime: file.type,
                    data,
                  });
                  await show(selected);
                })
              }
            >
              <label>
                PDF, JPEG or PNG · 5 MiB max
                <input
                  type="file"
                  required
                  accept=".pdf,.png,.jpg,.jpeg"
                  name="file"
                />
              </label>
            </Form>
          )}
          {d.files.map((f: Item, i: number) => (
            <button
              className="link"
              key={f.id}
              onClick={() =>
                run(async () => {
                  const r = await api(path + "/files/" + f.id);
                  saveFile(r.data, r.mime, "document." + r.mime.split("/")[1]);
                })
              }
            >
              Document {i + 1} · {f.mime}
            </button>
          ))}
          {edit && d.details && (
            <button
              onClick={() =>
                act(path + "/submit", { version: d.version }, "POST", selected)
              }
            >
              Submit for review
            </button>
          )}
          {office && d.status === "SUBMITTED" && (
            <>
              <Form
                title="Approve seat"
                save={(v) =>
                  act(
                    path + "/decision",
                    { ...v, decision: "APPROVED", version: d.version },
                    "POST",
                    selected,
                  )
                }
              >
                <Field k="section" options={sectionOptions(d.year)} />
              </Form>
              <Form
                title="Send decision"
                save={(v) =>
                  act(
                    path + "/decision",
                    { ...v, version: d.version },
                    "POST",
                    selected,
                  )
                }
              >
                <Field k="decision" options={["RETURNED", "REJECTED"]} />
                <Field
                  k="reason"
                  options={["DOCUMENTS", "DETAILS", "CAPACITY", "INELIGIBLE"]}
                />
              </Form>
            </>
          )}
          {office && d.status === "APPROVED" && (
            <Form
              title="Enrol student"
              save={(v) => act(path + "/enrol", { ...v, version: d.version })}
            >
              <Field k="account" label="Student account ID" />
              <Field k="admission" label="Permanent admission number" />
              <Field k="roll" />
              <Field k="start" type="date" />
            </Form>
          )}
        </article>
      )}
      {d && students && (
        <article key={selected + d.version}>
          <h3>
            {d.name} · {d.admission}
          </h3>
          <code>{selected}</code>
          {!teacher && (
            <p>
              {d.dob} · {d.address} · {d.phone}
            </p>
          )}
          {d.placements.map((p: Item) => (
            <p key={p.id}>
              {sectionOptions().find((s) => s[0] === p.section)?.[1] ||
                "Previous class"}{" "}
              · Roll {p.roll} · {p.start} – {p.end}
            </p>
          ))}
          {office && (
            <>
              <details>
                <summary>Correct student record</summary>
                <Form
                  title="Save correction"
                  save={(v) =>
                    act(
                      path,
                      { version: d.version, profile: v },
                      "PATCH",
                      selected,
                    )
                  }
                >
                  {profile(d)}
                </Form>
              </details>
              <details>
                <summary>Guardians</summary>
                {d.guardians.map((g: Item) => (
                  <button
                    className="link"
                    key={g.parent}
                    onClick={() => {
                      if (confirm("Revoke this guardian?"))
                        act(
                          path + "/guardians/" + g.parent,
                          {},
                          "DELETE",
                          selected,
                        );
                    }}
                  >
                    Revoke {g.parent}
                  </button>
                ))}
                <Form
                  title="Link verified guardian"
                  save={(v) =>
                    act(
                      path + "/guardians/" + v.parent,
                      { proof: v.proof, authority: true, adult: true },
                      "POST",
                      selected,
                    )
                  }
                >
                  <Field k="parent" label="Parent account ID" />
                  {proof}
                </Form>
              </details>
              <details>
                <summary>Transfer or promote</summary>
                <Form
                  title="Move student"
                  save={(v) =>
                    act(
                      "sections/" + v.section + "/enrolments",
                      { student: selected, roll: v.roll, start: v.start },
                      "POST",
                      selected,
                    )
                  }
                >
                  {choose}
                  <Field k="roll" />
                  <Field k="start" type="date" />
                </Form>
              </details>
            </>
          )}
          <h3>Attendance history</h3>
          {d.history.map((h: Item) => (
            <p key={h.id}>
              {h.day} · {h.slot} · {h.status}
            </p>
          ))}
        </article>
      )}
      {tab === "Attendance" && (
        <>
          <Form
            title="Open register"
            save={(v) =>
              run(async () => {
                L(undefined);
                const input = { day: v.day, slot: +v.slot };
                const url = "sections/" + v.section + "/attendance";
                L({ ...(await api(url + "/roster", input)), url, input });
              })
            }
          >
            {choose}
            <Field k="day" type="date" value={dateNow()} />
            <Field
              k="slot"
              type="number"
              label="Period · 1 for daily"
              value="1"
            />
          </Form>
          {roster && (
            <article>
              <b>
                {roster.input.day} · Period {roster.input.slot}
              </b>
              {!roster.rows.length ? (
                <p>No students enrolled.</p>
              ) : roster.rows[0].id ? (
                roster.rows.map((r: Item) => (
                  <article key={r.id}>
                    {r.roll} · {r.name} · {r.status}
                    {office && (
                      <details>
                        <summary>Correct</summary>
                        <Form
                          title="Save correction"
                          save={(v) =>
                            act(
                              "attendance/" + r.id,
                              { ...v, version: r.version },
                              "PATCH",
                            )
                          }
                        >
                          <Field k="status" options={states} />
                          <Field
                            k="reason"
                            options={[
                              "DATA_ENTRY",
                              "APPROVED_LEAVE",
                              "LATE_CONFIRMATION",
                            ]}
                          />
                        </Form>
                      </details>
                    )}
                  </article>
                ))
              ) : teacher ? (
                <Form
                  title="Finalise attendance"
                  save={(v) =>
                    act(
                      roster.url,
                      {
                        ...roster.input,
                        rows: roster.rows.map((r: Item) => ({
                          placement: r.placement,
                          status: v[r.placement],
                        })),
                      },
                      "PUT",
                    )
                  }
                >
                  {roster.rows.map((r: Item) => (
                    <Field
                      key={r.placement}
                      k={r.placement}
                      label={r.roll + " · " + r.name}
                      options={states}
                    />
                  ))}
                </Form>
              ) : (
                <p>Awaiting teacher submission.</p>
              )}
            </article>
          )}
        </>
      )}
    </div>
  );
}

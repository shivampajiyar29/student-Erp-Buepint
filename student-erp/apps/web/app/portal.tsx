"use client";
import { useState, useEffect, useRef, FormEvent } from "react";
import School from "./school";
const schoolTabs = (role: string) =>
  role === "OFFICE_ADMIN"
    ? ["Classes", "Admission", "Students", "Attendance"]
    : role === "TEACHER"
      ? ["Students", "Attendance"]
      : role === "PARENT"
        ? ["Admission", "Students"]
        : role === "STUDENT"
          ? ["Students"]
          : [];
type User = {
  role: string;
  id: string;
  active: boolean;
  version: number;
  handle?: string;
};
type Row = { id: string; state: string; kind: string };
const roles = ["OFFICE_ADMIN", "TEACHER", "ACCOUNTANT", "STUDENT", "PARENT"];
const label = (r: string) => r.replaceAll("_", " ").toLowerCase();
export default function Portal({ school }: { school: string }) {
  const csrf = useRef(""),
    [hi, H] = useState(false),
    [mode, M] = useState("loading"),
    [user, U] = useState<User>(),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [seed, S] = useState(""),
    [tab, T] = useState("Privacy"),
    [rows, R] = useState<Row[]>([]),
    [users, A] = useState<User[]>([]),
    [events, V] = useState<{ at: string; action: string; result: string }[]>(
      [],
    ),
    [invite, I] = useState(""),
    [detail, D] = useState("");
  const l = (en: string, h: string) => (hi ? h : en);
  async function api(
    path: string,
    body?: unknown,
    method = body ? "POST" : "GET",
  ) {
    const res = await fetch("/api/v1/" + path, {
      method,
      cache: "no-store",
      headers: body
        ? { "Content-Type": "application/json", "X-CSRF-Token": csrf.current }
        : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      if (
        res.status === 401 &&
        path !== "auth/login" &&
        path !== "auth/mfa/verify" &&
        mode === "home"
      ) {
        location.reload();
      }
      throw new Error(String(res.status));
    }
    const data = await res.json();
    if (data.csrf) csrf.current = data.csrf;
    return data;
  }
  async function run(fn: () => Promise<void>) {
    E("");
    B(true);
    try {
      await fn();
    } catch (e) {
      const n = Number((e as Error).message);
      E(
        n === 429
          ? l("Too many attempts. Try later.", "कुछ देर बाद प्रयास करें।")
          : n === 409
            ? l(
                "Conflict or no available reviewer. Refresh and check with the school.",
                "स्कूल से संपर्क करें।",
              )
            : l(
                "Request failed. Check your details or start again.",
                "जानकारी जाँचें या दोबारा शुरू करें।",
              ),
      );
    } finally {
      B(false);
    }
  }
  async function load(t: string) {
    I("");
    D("");
    T(t);
    R([]);
    A([]);
    V([]);
    if (!["Accounts", "Audit", "Privacy", "Cases"].includes(t)) return;
    if (t === "Accounts") A((await api("users")).accounts);
    else if (t === "Audit") V((await api("audit")).events);
    else
      R(
        (await api(t === "Privacy" ? "privacy/requests" : "privacy/cases"))
          .requests,
      );
  }
  async function home(u: User) {
    U(u);
    S("");
    M("home");
    await load("Privacy");
  }
  useEffect(() => {
    void run(async () => {
      const { stage, seed } = await api("auth/bootstrap");
      if (seed) S(seed);
      if (stage === "full") return home((await api("me")).user);
      M(stage === "pending" ? "verify" : "login");
    });
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  async function logout() {
    await api("auth/logout", {});
    location.reload();
  }
  function sign(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    void run(async () => {
      const data = await api(
        "auth/" + (mode === "verify" ? "mfa/verify" : mode),
        body,
      );
      if (data.user) return home(data.user);
      if (data.step === "enrol") S((await api("auth/mfa/enrol", {})).seed);
      M("verify");
    });
  }
  return (
    <main>
      <header>
        <b>
          <span>V</span> Vidya
        </b>
        <button className="link" onClick={() => H(!hi)}>
          {hi ? "English" : "हिन्दी"}
        </button>
      </header>
      <section className={mode === "home" ? "wide" : ""}>
        <small>
          {school} / {l("School portal", "स्कूल पोर्टल")}
        </small>
        {error && <p role="alert">{error}</p>}
        <fieldset disabled={busy}>
          {mode === "loading" ? (
            <p>{l("Opening portal…", "कृपया प्रतीक्षा करें…")}</p>
          ) : mode !== "home" ? (
            <>
              <h1>
                {mode === "verify"
                  ? l("Two-step sign in", "दो चरणों में लॉगिन")
                  : mode === "login"
                    ? l("Welcome back", "स्वागत है")
                    : mode === "activate"
                      ? l("Activate account", "खाता चालू करें")
                      : l("Recover account", "खाता वापस पाएँ")}
              </h1>
              <form key={mode} onSubmit={sign}>
                {mode === "verify" ? (
                  <>
                    {seed && (
                      <p>
                        {l(
                          "Add this setup key to your authenticator. Keep it private.",
                          "यह गोपनीय कुंजी अपने ऑथेंटिकेटर में डालें।",
                        )}
                        <code>{seed}</code>
                      </p>
                    )}
                    <label>
                      {l("Authenticator code", "सुरक्षा कोड")}
                      <input
                        name="code"
                        autoComplete="one-time-code"
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        required
                      />
                    </label>
                  </>
                ) : (
                  <>
                    {mode === "login" ? (
                      <label>
                        {l("School username", "यूज़र नाम")}
                        <input
                          name="login"
                          autoComplete="username"
                          required
                          maxLength={40}
                        />
                      </label>
                    ) : (
                      <label>
                        {l("Single-use code from school", "स्कूल से मिला कोड")}
                        <input name="token" autoComplete="off" required />
                      </label>
                    )}
                    <label>
                      {mode === "login"
                        ? l("Password", "पासवर्ड")
                        : l(
                            "New password · 15+ characters",
                            "नया पासवर्ड · कम से कम 15 अक्षर",
                          )}
                      <input
                        type="password"
                        name="password"
                        minLength={15}
                        maxLength={128}
                        autoComplete={
                          mode === "login" ? "current-password" : "new-password"
                        }
                        required
                      />
                    </label>
                  </>
                )}
                <button>{l("Continue", "आगे बढ़ें")} →</button>
              </form>
              <nav>
                {mode === "login" ? (
                  <>
                    <button className="link" onClick={() => M("activate")}>
                      {l("First sign in", "पहली बार लॉगिन")}
                    </button>
                    <button className="link" onClick={() => M("recovery")}>
                      {l("Recovery", "रिकवरी")}
                    </button>
                  </>
                ) : (
                  <button
                    className="link"
                    onClick={() =>
                      mode === "verify" ? run(logout) : M("login")
                    }
                  >
                    {l("Back to sign in", "लॉगिन पर लौटें")}
                  </button>
                )}
              </nav>
            </>
          ) : (
            user && (
              <>
                <h1>{label(user.role)}</h1>
                <nav>
                  {[
                    ...schoolTabs(user.role),
                    "Privacy",
                    ...(user.role === "SUPER_ADMIN"
                      ? ["Accounts", "Audit"]
                      : user.role === "OFFICE_ADMIN"
                        ? ["Cases"]
                        : []),
                  ].map((t) => (
                    <button
                      key={t}
                      className={tab === t ? "" : "link"}
                      onClick={() => run(() => load(t))}
                    >
                      {t}
                    </button>
                  ))}
                  <button className="link" onClick={() => run(logout)}>
                    {l("Sign out", "लॉग आउट")}
                  </button>
                </nav>
                {schoolTabs(user.role).includes(tab) && (
                  <School
                    key={tab}
                    {...{ role: user.role, api, run, tab, hi }}
                  />
                )}
                {tab === "Privacy" && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = e.currentTarget;
                      void run(async () => {
                        await api(
                          "privacy/requests",
                          Object.fromEntries(new FormData(f)),
                        );
                        f.reset();
                        await load(tab);
                      });
                    }}
                  >
                    <label>
                      {l("My data request", "मेरे डेटा का अनुरोध")}
                      <select name="kind">
                        {["ACCESS", "CORRECTION", "ERASURE", "GRIEVANCE"].map(
                          (k) => (
                            <option key={k}>{k}</option>
                          ),
                        )}
                      </select>
                    </label>
                    <label>
                      {l(
                        "Details · never include passwords or codes",
                        "विवरण · पासवर्ड या कोड नहीं लिखें",
                      )}
                      <textarea name="detail" maxLength={1000} required />
                    </label>
                    <button>{l("Send request", "अनुरोध भेजें")}</button>
                  </form>
                )}
                {rows.map((x) => (
                  <article key={x.id}>
                    {x.kind} · {x.state}
                    {tab === "Cases" && (
                      <>
                        <button
                          className="link"
                          onClick={() =>
                            run(async () =>
                              D((await api("privacy/cases/" + x.id)).detail),
                            )
                          }
                        >
                          Read
                        </button>
                        {x.state === "OPEN" &&
                          ["RESOLVED", "DECLINED"].map((state) => (
                            <button
                              key={state}
                              className="link"
                              onClick={() =>
                                run(async () => {
                                  await api(
                                    "privacy/cases/" + x.id,
                                    { state },
                                    "PATCH",
                                  );
                                  await load(tab);
                                })
                              }
                            >
                              {state}
                            </button>
                          ))}
                      </>
                    )}
                  </article>
                ))}
                {detail && <p>{detail}</p>}
                {tab === "Accounts" && (
                  <>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = e.currentTarget;
                        void run(async () => {
                          const a = await api(
                            "users",
                            Object.fromEntries(new FormData(f)),
                          );
                          f.reset();
                          await load(tab);
                          I(a.user.id + " / " + a.token);
                        });
                      }}
                    >
                      <label>
                        New username
                        <input name="login" required />
                      </label>
                      <label>
                        Role
                        <select name="role">
                          {roles.map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                      </label>
                      <button>Issue invitation</button>
                    </form>
                    {invite && (
                      <p>
                        Account ID / one-time code · share privately
                        <code>{invite}</code>
                      </p>
                    )}
                    {users.map((x) => (
                      <article key={x.id}>
                        {label(x.role)} · {x.active ? "active" : "disabled"}
                        <code>{x.id}</code>
                        {x.role !== "SUPER_ADMIN" && (
                          <>
                            <button
                              className="link"
                              onClick={() =>
                                run(async () => {
                                  await api(
                                    "users/" + x.id,
                                    { active: !x.active, version: x.version },
                                    "PATCH",
                                  );
                                  await load(tab);
                                })
                              }
                            >
                              {x.active ? "Disable" : "Enable"}
                            </button>
                            {roles.slice(0, 3).includes(x.role) && (
                              <select
                                aria-label="Change role"
                                value={x.role}
                                onChange={(e) => {
                                  const role = e.target.value;
                                  if (
                                    confirm("Change role and revoke sessions?")
                                  )
                                    void run(async () => {
                                      await api(
                                        "users/" + x.id,
                                        { role, version: x.version },
                                        "PATCH",
                                      );
                                      await load(tab);
                                    });
                                }}
                              >
                                {roles.slice(0, 3).map((r) => (
                                  <option key={r}>{r}</option>
                                ))}
                              </select>
                            )}
                          </>
                        )}
                      </article>
                    ))}
                  </>
                )}
                {events.map((x, i) => (
                  <article key={i}>
                    {new Date(x.at).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}{" "}
                    · {x.action} · {x.result}
                  </article>
                ))}
              </>
            )
          )}
        </fieldset>
      </section>
      <footer>
        {l(
          "Private access • Use only your school account",
          "निजी प्रवेश • केवल अपने स्कूल खाते का उपयोग करें",
        )}
      </footer>
    </main>
  );
}

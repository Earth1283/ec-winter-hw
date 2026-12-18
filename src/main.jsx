import { Bonus, BonusPreview } from "./Bonus.jsx";
import { Countdown, useWaiting } from "./Countdown.jsx";
import { applyPractice } from "./practice.js";
import { useNavigation, useEntryState } from "./navigation.js";
import { Settings, Auth, post } from "./Settings.jsx";
import React, { useState, useEffect, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  House,
  ChartBar,
  BookmarkSimple,
  CaretDown,
  CaretRight,
  CalendarBlank,
  ArrowRight,
  ArrowLeft,
  ClockCounterClockwise,
  PencilLine,
  Snowflake,
  UsersThree,
  Books,
  CheckCircle,
  XCircle,
  SignOut,
  ChalkboardTeacher,
  Student,
  Notebook,
  Gear,
} from "@phosphor-icons/react";
import DOMPurify from "dompurify";
import "./style.css";
const Examiner = lazy(() => import("./Examiner.jsx"));
const Teacher = lazy(() => import("./Teacher.jsx"));
const date = (time, options = { month: "short", day: "numeric" }) =>
  new Date(time).toLocaleDateString("en-US", options);
const accuracy = (answers) =>
  Math.round((100 * answers.filter((a) => a.correct).length) / answers.length) +
  "%";
const tabs = [
  ["Home", House],
  ["Progress", ChartBar],
  ["Saved", BookmarkSimple],
];
const staff = [
  ["Overview", House],
  ["Students", UsersThree],
  ["Questions", Books],
];
function Header({ page, go, teacher, user, logout }) {
  const [open, set] = useState(false);
  const home = teacher ? "Overview" : "Home";
  return (
    <header>
      <div className="wrap between">
        <button className="logo" onClick={() => go(home)}>
          <BookOpen weight="fill" size={35} />
          English C
        </button>
        <nav>
          {(teacher ? staff : tabs).map(([t, Icon]) => (
            <button
              key={t}
              aria-current={page === t ? "page" : undefined}
              onClick={() => go(t)}
            >
              <Icon size={20} weight={page === t ? "fill" : "regular"} />
              {t}
            </button>
          ))}
        </nav>
        <div
          className="account"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) set(false);
          }}
          onKeyDown={(e) => e.key === "Escape" && set(false)}
        >
          <button aria-expanded={open} onClick={() => set(!open)}>
            <span className="avatar">
              {user
                ? user.name
                    .split(" ")
                    .slice(0, 2)
                    .map((n) => n[0])
                    .join("")
                    .toUpperCase()
                : teacher
                  ? "ML"
                  : "AC"}
            </span>
            <span>{user?.name || (teacher ? "Ms. Lee" : "Alex Chen")}</span>
            <CaretDown size={15} />
          </button>
          {open && (
            <div className="menu">
              <button
                onClick={() => {
                  set(false);
                  go("Settings");
                }}
              >
                <Gear />
                Settings
              </button>
              {!user && (
                <button onClick={() => go(teacher ? "Home" : "Overview")}>
                  {teacher ? <Student /> : <ChalkboardTeacher />}
                  {teacher ? "Student" : "Teacher"} preview
                </button>
              )}
              <button
                onClick={() => {
                  set(false);
                  user ? logout() : go("Sign in");
                }}
              >
                <SignOut />
                {user ? "Sign out" : "Sign in"}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
function Recent({ history, go, compact = false }) {
  return (
    <section className="panel recent">
      <div className="between">
        <h2>
          <ClockCounterClockwise />{" "}
          {compact ? "Recent sessions" : "Session history"}
        </h2>
        {compact && (
          <button className="link" onClick={() => go("Progress")}>
            View all <ArrowRight />
          </button>
        )}
      </div>
      {!history.length && <p>Your completed sessions will appear here.</p>}
      {history.slice(0, compact ? 3 : undefined).map((h) => (
        <button
          className="session"
          key={h.time}
          onClick={() => go("Summary", h.time)}
        >
          <Notebook size={21} />
          <strong>
            {date(h.time, { month: "short", day: "numeric", weekday: "short" })}
          </strong>
          <span>{h.size} problems</span>
          <b>{accuracy(h.answers)}</b>
          <CaretRight />
        </button>
      ))}
    </section>
  );
}
function Home({ s, go, send, pending }) {
  const [size, choose] = useEntryState(
    "size",
    Number(document.documentElement.dataset.problems) || 20,
  );
  const total =
    s.history.reduce((n, h) => n + h.size, 0) + (s.active?.answers.length || 0);
  const goal = s.user
    ? s.goal
    : { kind: "Total", target: 200, due: "2027-01-15", count: total };
  const n = goal?.target ? goal.count : total;
  const due = goal?.due
    ? new Date(goal.due + "T00:00:00Z").toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        timeZone: "UTC",
      })
    : "";
  return (
    <>
      <div className="between greeting">
        <h1>Welcome back, {s.user?.name.split(" ")[0] || "Alex"}</h1>
        <span>
          <CalendarBlank size={19} />
          {date(Date.now(), { weekday: "long", month: "long", day: "numeric" })}
        </span>
      </div>
      <section className="banner">
        <div className="goal">
          <h2>
            <Snowflake weight="bold" />
            {goal?.kind === "Daily"
              ? "Daily goal"
              : goal?.kind === "Weekly"
                ? "Weekly goal"
                : goal?.target
                  ? "Winter homework"
                  : "Open practice"}
          </h2>
          <div className="between metric">
            <div>
              <strong>{n}</strong>{" "}
              <span>
                {goal?.target
                  ? "of " + goal.target + " problems"
                  : "problems answered"}
              </span>
            </div>
            {goal?.target && (
              <b>{Math.min(100, Math.floor((n * 100) / goal.target))}%</b>
            )}
          </div>
          {goal?.target ? <progress value={n} max={goal.target} /> : <br />}
          <div className="due">
            <CalendarBlank />
            {!goal?.target
              ? "No deadline"
              : n >= goal.target
                ? "Goal reached"
                : (Date.now() >= Date.parse(goal.due) + 86400000
                    ? "Ended "
                    : "Due ") + due}
          </div>
        </div>
      </section>
      <div className="homegrid">
        <section className="panel start">
          <h2>
            <PencilLine />
            {s.active ? "Continue practice" : "Start a session"}
          </h2>
          {s.active ? (
            <>
              <p>
                {s.active.answers.length} of {s.active.size} problems answered
              </p>
              <progress value={s.active.answers.length} max={s.active.size} />
              <button
                className="primary"
                onClick={() => go("Practice", s.active.id)}
              >
                Resume session <ArrowRight />
              </button>
            </>
          ) : (
            <>
              <p>How many problems would you like to practice?</p>
              <div className="sizes">
                {[20, 40, 60].map((x) => (
                  <button
                    key={x}
                    aria-pressed={size === x}
                    onClick={() => choose(x)}
                  >
                    {x}
                  </button>
                ))}
              </div>
              <button
                className="primary"
                disabled={pending}
                onClick={() => send({ action: "start", size }, "Practice")}
              >
                Practice {size} problems <ArrowRight />
              </button>
            </>
          )}
        </section>
        <Recent history={s.history} go={go} compact />
      </div>
    </>
  );
}
function Summary({ s, go, index }) {
  const h = s.history.find((item) => String(item.time) === index);
  const answers = h
    ? h.answers
    : [...s.history, ...(s.active ? [s.active] : [])].flatMap((v) => v.answers);
  if (!answers.length)
    return (
      <section className="panel">
        <h2>My progress</h2>
        <p>Complete a problem to see your progress.</p>
        <button className="link" onClick={() => go("Home")}>
          Start practicing
        </button>
      </section>
    );
  const skills = Object.groupBy(answers, (a) => s.skills[a.id]);
  return (
    <>
      {h && (
        <button className="link" onClick={() => go("Progress")}>
          <ArrowLeft />
          Progress
        </button>
      )}
      <h1>{h ? "Session summary" : "My progress"}</h1>
      <p>
        {h && date(h.time) + " — "}
        {answers.length} problems answered, {accuracy(answers)} correct
      </p>
      <div className="homegrid">
        <section className="panel">
          <h2>
            <ChartBar />
            Accuracy by skill
          </h2>
          {Object.entries(skills).map(([key, list]) => (
            <div className="skill" key={key}>
              <div className="between">
                {key}
                <strong>{accuracy(list)}</strong>
              </div>
              <progress
                max={list.length}
                value={list.filter((a) => a.correct).length}
              />
            </div>
          ))}
        </section>
        {h ? (
          <List s={s} ids={answers.map((a) => a.id)} go={go} />
        ) : (
          <Recent history={s.history} go={go} />
        )}
      </div>
    </>
  );
}
function List({ s, ids, go }) {
  const results = new Map(
    [...s.history, ...(s.active ? [s.active] : [])].flatMap((session) =>
      session.answers.map((answer) => [answer.id, answer.correct]),
    ),
  );

  return (
    <section className="panel">
      <h2>{ids === s.saved ? "Saved problems" : "Review answers"}</h2>
      {!ids.length && (
        <p>Use the bookmark on a problem to save it for review.</p>
      )}
      {ids.map((id, i) => (
        <button
          className="row"
          key={id}
          onClick={() => go(s.skills[id] ? "Review" : "Practice", id)}
        >
          <span className="reviewNumber">{i + 1}.</span>
          <span className="reviewSkill">
            {s.skills[id] || s.active?.item.skill}
          </span>
          {!results.has(id) ? (
            <span className="result">Pending</span>
          ) : results.get(id) ? (
            <span className="result right">
              <CheckCircle weight="fill" aria-hidden="true" />
              Correct
            </span>
          ) : (
            <span className="result missed">
              <XCircle weight="fill" aria-hidden="true" />
              Incorrect
            </span>
          )}
          <CaretRight aria-hidden="true" />
        </button>
      ))}
    </section>
  );
}
// Keep passage emphasis and table alignment, without allowing arbitrary inline styles.
DOMPurify.addHook("uponSanitizeAttribute", (_, attr) => {
  if (attr.attrName === "style")
    attr.keepAttr =
      /^((text-decoration: underline|text-align: (center|left|right)|vertical-align: bottom|caption-side: top|padding-left: ?[12]em|margin-bottom: 0|text-indent: -1em);? *)+$/.test(
        attr.attrValue,
      );
});
function Rich({ html }) {
  return (
    <div
      className="rich"
      dangerouslySetInnerHTML={{
        __html: DOMPurify.sanitize(html, {
          FORBID_TAGS: ["style", "foreignObject"],
        }),
      }}
    />
  );
}
// Start from the server's remaining duration so device clock settings don't matter.
function received(data) {
  if (data.bonus) data.bonus.until = performance.now() + data.bonus.waitMs;
  return data;
}
function Question({ s, review, go, send, back, pending }) {
  const bonus = review ? null : s.bonus;
  const until = bonus?.until;
  const waiting = useWaiting(until);
  const [choice, set] = useEntryState("choice", "");
  const [loaded, load] = useState(null);
  const [returned, finish] = useEntryState("examined", false);
  const { saver, network } = document.documentElement.dataset;
  const [openExam, open] = useState(
    !(saver === "On" || (network === "slow" && saver !== "Off")),
  );
  useEffect(() => {
    if (!review) return;
    const controller = new AbortController();
    fetch("/api/review/" + review, { signal: controller.signal })
      .then((r) => r.json())
      .then(load)
      .catch(() => {
        if (!controller.signal.aborted) go("Home", null, true);
      });
    return () => controller.abort();
  }, [review]);
  const q = review ? loaded : s.active?.item;
  if (!q) return <p>Loading problem…</p>;
  const a = s.active;
  const saved = s.saved.includes(q.id);
  const done = a?.answers.length === a?.size;
  const script = bonus?.script ?? null;
  function resume() {
    finish(true);
    window.scrollTo(0, 0);
  }
  if (script !== null && (!returned || waiting) && openExam)
    return (
      <Suspense
        fallback={
          waiting ? (
            <Countdown until={until} />
          ) : (
            <button className="link" onClick={resume}>
              Return to practice
            </button>
          )
        }
      >
        <Examiner
          index={script}
          close={resume}
          waiting={waiting}
          until={until}
          saveExit={() => go("Home")}
        />
      </Suspense>
    );
  return (
    <>
      <div className="between">
        <button className="link" onClick={review ? back : () => go("Home")}>
          <ArrowLeft />
          {review ? "Back" : "Save & exit"}
        </button>
        <strong>
          {review
            ? "Review"
            : `Problem ${a.answers.length + (q.key ? 0 : 1)} of ${a.size}`}
        </strong>
        <button
          className="link"
          disabled={pending}
          aria-pressed={saved}
          onClick={() => send({ action: "bookmark", id: q.id })}
        >
          <BookmarkSimple weight={saved ? "fill" : "regular"} />
          {saved ? "Saved" : "Save"}
        </button>
      </div>
      {!review && <progress value={a.answers.length} max={a.size} />}
      <section className="panel practice">
        <div>
          <p>SAT Reading and Writing</p>
          <Rich html={q.passage} />
        </div>
        <div>
          <Rich html={q.stem} />
          {q.choices.map((html, i) => {
            const letter = "ABCD"[i];
            return (
              <button
                key={i}
                disabled={pending || !!q.key}
                aria-pressed={(q.choice || choice) === letter}
                className={
                  "option " +
                  (q.key === letter
                    ? "correct"
                    : q.choice === letter
                      ? "wrong"
                      : "")
                }
                onClick={() => set(letter)}
              >
                <b>{letter}</b>
                <Rich html={html} />
              </button>
            );
          })}
          {q.key && (
            <div className="feedback">
              <h2 role="status">
                {q.correct ? (
                  <>
                    <CheckCircle />
                    Correct
                  </>
                ) : (
                  <>
                    <XCircle />
                    The answer is {q.key}
                  </>
                )}
              </h2>
              {bonus && script === null && (!returned || waiting) && (
                <Bonus
                  close={() => finish(true)}
                  waiting={waiting}
                  until={until}
                />
              )}
              {script !== null && !returned && (
                <>
                  <button className="link" onClick={() => open(true)}>
                    Open examiner assignment <ArrowRight />
                  </button>
                  {waiting && <Countdown until={until} />}
                </>
              )}
              <Rich html={q.explanation} />
            </div>
          )}
          {!review && !waiting && (
            <button
              className="primary"
              disabled={pending || (!choice && !q.key)}
              onClick={() =>
                q.key
                  ? send(
                      { action: "next", id: q.id },
                      done ? "Summary" : "Practice",
                    )
                  : send({ action: "answer", choice, id: q.id })
              }
            >
              {q.key
                ? done
                  ? "View summary"
                  : "Next problem"
                : "Check answer"}
              <ArrowRight />
            </button>
          )}
        </div>
      </section>
    </>
  );
}
function App() {
  const [[page, arg], go] = useNavigation();
  const [s, update] = useState(null);
  const [pending, wait] = useState(false);
  const [error, fail] = useState("");
  const user = s?.user;
  const staffUser = user && user.role !== "student";
  const staffPage =
    page === "Examiner preview" ||
    staff.some(([t]) => t === page) ||
    page === "Goals" ||
    page === "Bonus preview";
  const teacher = staffUser || (!user && staffPage);
  const review =
    page === "Review" || (page === "Practice" && arg !== s?.active?.id);
  useEffect(() => {
    fetch("/api/state")
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(received)
      .then(update)
      .catch(() => fail("Could not load practice. Refresh to try again."));
    const restore = (e) => {
      if (e.persisted) location.reload();
    };
    const sync = (e) => {
      if (e.key === "ec.session") location.reload();
    };
    window.addEventListener("pageshow", restore);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("storage", sync);
    };
  }, []);
  let redirect;
  if (s?.signInRequired) {
    if (!["Sign in", "Activate"].includes(page)) redirect = "Sign in";
  } else if (s) {
    if (
      user &&
      page !== "Settings" &&
      (staffUser !== staffPage || ["Sign in", "Activate"].includes(page))
    )
      redirect = staffUser ? "Overview" : "Home";
    else if (
      page === "Summary" &&
      !s.history.some((h) => String(h.time) === arg)
    )
      redirect = "Progress";
    else if (
      (page === "Review" || page === "Practice") &&
      (!arg || (review && !Object.hasOwn(s.skills, arg)))
    )
      redirect = "Home";
  }
  useEffect(() => {
    if (redirect) go(redirect, null, true);
    document.title = page + " | English C";
    fail("");
  }, [page, arg, redirect]);
  async function logout() {
    try {
      await post("logout");
      try {
        localStorage.setItem("ec.session", String(Date.now()));
      } catch {}
      history.replaceState(null, "", "/#login");
      location.reload();
    } catch {
      fail("Unable to sign out. Please try again.");
    }
  }
  async function send(body, next) {
    if (pending) return;
    wait(true);
    fail("");
    const origin = location.href;
    try {
      const data = applyPractice(
        s,
        received(await post("practice", { ...body, revision: s.revision })),
      );
      if (data.user?.username !== user?.username) {
        location.reload();
        return;
      }
      update(data);
      if (next && location.href === origin) {
        if (data.active) go("Practice", data.active.id);
        else if (data.history.length) go("Summary", data.history[0].time);
        else go("Home");
      }
    } catch (e) {
      fail(
        e instanceof TypeError
          ? "Connection interrupted. Try again to sync your practice."
          : e.message,
      );
    } finally {
      wait(false);
    }
  }
  if (!s || s.signInRequired) {
    return (
      <>
        <header>
          <div className="wrap between">
            <span className="logo">
              <BookOpen weight="fill" size={35} />
              English C
            </span>
          </div>
        </header>
        <main className="wrap">
          {error && <p role="alert">{error}</p>}
          {s && !redirect && (
            <Auth
              key={page}
              mode={page === "Activate" ? "activate" : "login"}
              go={go}
            />
          )}
        </main>
      </>
    );
  }
  return (
    <>
      <Header key={"header-" + page} {...{ page, go, teacher, user, logout }} />
      <main className="wrap" key={staffPage ? "staff" : page}>
        {error && <p role="alert">{error}</p>}
        {s && !redirect && (
          <>
            {page === "Home" && <Home {...{ s, go, send, pending }} />}
            {(page === "Progress" || page === "Summary") && (
              <Summary s={s} go={go} index={arg} />
            )}
            {page === "Saved" && <List s={s} go={go} ids={s.saved} />}
            {(page === "Review" || page === "Practice") && (
              <Question
                key={arg}
                {...{ s, go, send, pending }}
                review={review ? arg : null}
                back={() =>
                  history.state?.from !== undefined
                    ? history.back()
                    : go("Progress")
                }
              />
            )}
            {page === "Bonus preview" && <BonusPreview go={go} slug={arg} />}
            {page === "Examiner preview" && (
              <Suspense fallback={<p>Loading script…</p>}>
                <Examiner preview close={() => go("Questions")} />
              </Suspense>
            )}
            {staffPage &&
              page !== "Examiner preview" &&
              page !== "Bonus preview" && (
                <Suspense fallback={<p>Loading preview…</p>}>
                  <Teacher {...{ page, go, user }} />
                </Suspense>
              )}
            {page === "Settings" && <Settings {...{ user, go }} />}
            {["Sign in", "Activate"].includes(page) && (
              <Auth mode={page === "Activate" ? "activate" : "login"} go={go} />
            )}
          </>
        )}
      </main>
      <footer className="wrap between">
        {user ? (
          <>
            <span>English C</span>
            <button onClick={() => go("Settings")}>
              <Gear /> Settings
            </button>
          </>
        ) : (
          <>
            <button onClick={() => go("Sign in")}>Sign in</button>
            <button onClick={() => go(teacher ? "Home" : "Overview")}>
              {teacher ? <Student /> : <ChalkboardTeacher />}{" "}
              {teacher ? "Student" : "Teacher"} view <ArrowRight />
            </button>
          </>
        )}
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);

import Goals from "./Goals.jsx";
import { post } from "./Settings.jsx";
import { Accounts } from "./Accounts.jsx";
import React, { useState, useEffect, Activity } from "react";
import {
  Copy,
  Plus,
  UsersThree,
  Flag,
  Target,
  ArrowRight,
  CheckCircle,
} from "@phosphor-icons/react";
import format from "./question-format.md?raw";
const students = [
  "Ari Park",
  "Clara Wang",
  "Evan Lin",
  "Ivy Hill",
  "James Ma",
  "Lana Wu",
  "Noah Reed",
  "Will Sun",
].map((name, i) => ({
  name,
  room: 301 + (i % 3),
  section: ["S 3", "S+ 2", "H 1", "S+ 1"][i % 4],
  count: [84, 120, 32, 0, 92, 68, 200, 110][i],
}));
for (const s of students) {
  s.username = s.name.toLowerCase().replace(" ", ".");
  s.level = s.section.split(" ")[0];
  s.goal = {
    kind: "Total",
    count: s.count,
    target: 200,
    due: "2027-01-15",
    version: 1,
  };
}
function PracticeFlags({ list, reload }) {
  const [error, fail] = useState("");
  const flagged = list
    .filter((r) => r.reviewFlag)
    .sort((a, b) => Number(b.reviewFlag.rapid) - Number(a.reviewFlag.rapid));
  if (!flagged.length) return null;
  async function dismiss(username, id) {
    try {
      await post("staff/review", { username, id });
      await reload();
    } catch (e) {
      fail(e.message);
    }
  }
  return (
    <details className="flags">
      <summary>
        <Flag weight="fill" /> Practice patterns to review ({flagged.length})
      </summary>
      <p>
        These patterns can occur during genuine practice. Check the context
        before drawing conclusions. Timing includes network delays.
      </p>
      {flagged.map(({ name, username, reviewFlag: f }) => (
        <div key={username} className="flagItem">
          <div>
            <strong>
              {name} (@{username})
            </strong>
            <small>
              {f.rapid
                ? "Rapid answers with high accuracy"
                : "Sustained high accuracy"}{" "}
              — {f.correct} of 20 correct
            </small>
            <small>
              {f.measured
                ? f.fast +
                  " of " +
                  f.measured +
                  " timed answers under 3 seconds. "
                : ""}
              {new Date(f.time).toLocaleString()}
            </small>
          </div>
          <button className="link" onClick={() => dismiss(username, f.id)}>
            Mark reviewed
          </button>
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
function Estimates({ list }) {
  return (
    <details className="estimates">
      <summary>Adaptive practice estimates</summary>
      <p>
        Provisional Rasch estimates use up to 60 recent answers. Higher numbers
        suggest readiness for harder questions. Smaller uncertainty means a more
        precise estimate. These numbers are for practice planning only.
      </p>
      {list.map(({ username, name, irt }) => (
        <div key={username} className="estimate">
          <span>
            {name}
            <small>@{username}</small>
          </span>
          {irt ? (
            <b>
              {irt.theta.toFixed(2)} logits
              <small>Uncertainty {irt.sd.toFixed(2)} SD</small>
              <small>
                {irt.responses} {irt.responses === 1 ? "answer" : "answers"}
              </small>
            </b>
          ) : (
            <span>No answers yet</span>
          )}
        </div>
      ))}
    </details>
  );
}
function status(s) {
  const g = s.goal;
  if (!g) return "No goal";
  if (!g.target) return "Open practice";
  if (g.count >= g.target) return "Complete";
  if (g.due < new Date().toISOString().slice(0, 10)) return "Past due";
  if (!g.count) return "Not started";
  if (!g.assigned) return g.count >= 60 ? "On track" : "Behind";
  const now = Date.now();
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  if (g.kind === "Weekly")
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const span = g.kind === "Weekly" ? 7 : 1;
  const from =
    g.kind === "Total" ? g.assigned : Math.max(g.assigned, start.getTime());
  const end = Math.min(
    Date.parse(g.due) + 86400000,
    g.kind === "Total" ? Infinity : start.getTime() + span * 86400000,
  );
  return g.count / g.target >= (now - from) / (end - from)
    ? "On track"
    : "Behind";
}
const levels = ["H", "S+", "S"];
const sections = [...new Set(students.map((s) => s.section))];
const groups = [
  ...sections,
  ...levels,
  ...[301, 302, 303].map((x) => "Homeroom " + x),
];
const matches = (s, g) =>
  [s.section, s.section.split(" ")[0], "Homeroom " + s.room, s.name].includes(
    g,
  );
const options = (list) => list.map((x) => <option key={x}>{x}</option>);
const example = `Skill: Transitions
Difficulty: Medium
Passage: The lake looks still. ______, a strong current runs beneath the surface.
Question: Which transition best completes the text?
A) Similarly
B) However
C) Therefore
D) For example
Answer: B
Explanation: However signals the contrast between the surface and the current below.`;
function Questions() {
  const [raw, set] = useState("");
  const [copied, copy] = useState("");
  const [preview, show] = useState(false);
  async function instructions() {
    try {
      await navigator.clipboard.writeText(format);
      copy("Copied");
    } catch {
      copy("Select and copy the instructions below");
    }
  }
  return (
    <>
      <h1>Questions</h1>
      <p>1,845 SAT Reading and Writing problems in the archive</p>
      <section className="panel">
        <div className="between">
          <h2>Custom questions</h2>
          <button className="link" onClick={instructions}>
            <Copy />
            {copied || "Copy AI instructions"}
          </button>
        </div>
        {copied && copied !== "Copied" && (
          <textarea
            readOnly
            onFocus={(e) => e.target.select()}
            value={format}
          />
        )}
        <p>
          Preview only. Separate questions with --- on its own line. This preview
          stays in your browser and does not add questions to student practice.
        </p>
        <textarea
          aria-label="Custom questions"
          rows={12}
          placeholder={example}
          value={raw}
          onChange={(e) => {
            set(e.target.value);
            show(false);
          }}
        />
        <div className="between">
          <button
            className="link"
            onClick={() => {
              set(example);
              show(false);
            }}
          >
            Load example
          </button>
          <button
            className="primary"
            disabled={!raw.trim()}
            onClick={() => show(true)}
          >
            Preview import <ArrowRight />
          </button>
        </div>
        {preview &&
          raw
            .trim()
            .split(/^---[ \t]*$/m)
            .map((block, i) => {
              const result = block
                .trim()
                .match(
                  /^Skill:[ \t]*(.+)\nDifficulty:[ \t]*(Easy|Medium|Hard)\s*\nPassage:([\s\S]*?)\nQuestion:[ \t]*(.+)\nA\) *(.+)\nB\) *(.+)\nC\) *(.+)\nD\) *(.+)\nAnswer: *([ABCD]) *\nExplanation:([\s\S]+)$/i,
                );
              return (
                <div key={i} className="preview">
                  {result &&
                  result.slice(1).every((x, j) => j === 2 || x.trim()) ? (
                    <>
                      <strong>
                        {result[1]} ({result[2]})
                      </strong>
                      <p>{result[4]}</p>Answer {result[9]} — {result[10]}
                    </>
                  ) : (
                    "Check question " +
                    (i + 1) +
                    " for missing fields, difficulty or answer letter."
                  )}
                </div>
              );
            })}
      </section>
    </>
  );
}
function Roster() {
  const [raw, set] = useState("");
  const [section, assign] = useState("");
  const [preview, show] = useState(false);
  const rows = raw
    .trim()
    .split("\n")
    .map((x) => x.split(",").map((v) => v.trim()));
  const used = new Set();
  return (
    <section className="panel">
      <h2>Import students</h2>
      <p>
        Paste a name and homeroom number or level per line. Use sample names
        only.
      </p>
      <label>
        Teaching section
        <input
          list="sections"
          placeholder="Optional, e.g. S+ 2"
          value={section}
          onChange={(e) => {
            assign(e.target.value);
            show(false);
          }}
        />
      </label>
      <datalist id="sections">{options(sections)}</datalist>
      <textarea
        aria-label="Roster"
        rows={6}
        value={raw}
        placeholder={"Ari Park, 301\nTaylor Liu, S+"}
        onChange={(e) => {
          set(e.target.value);
          show(false);
        }}
      />
      <button
        className="primary"
        disabled={!raw.trim()}
        onClick={() => show(true)}
      >
        Review matches
      </button>
      {preview &&
        rows.map(([name, group, ...extra], i) => {
          let username = name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ".");
          const base = username;
          let n = 2;
          while (used.has(username)) username = base + n++;
          used.add(username);
          const duplicate =
            students.some((s) => s.name.toLowerCase() === name.toLowerCase()) ||
            username !== base;
          const issue =
            !name ||
            extra.length ||
            !(/^\d+$/.test(group) || levels.includes(group))
              ? "Check row format"
              : section &&
                  (!/^(H|S\+?) \d+$/.test(section) ||
                    (levels.includes(group) &&
                      !section.startsWith(group + " ")))
                ? "Check section and level"
                : duplicate
                  ? "Review name match"
                  : "New student";
          return (
            <div key={i} className="preview">
              {name} ({group}) {section} — {issue}{" "}
              {issue === "New student" && "@" + username}
            </div>
          );
        })}
    </section>
  );
}
function Access() {
  const [selected, set] = useState(["S 3", "S+ 2"]);
  const names = students
    .filter((s) => selected.some((g) => matches(s, g)))
    .map((s) => s.name);
  return (
    <section className="panel">
      <h2>Teacher access</h2>
      <p>Ms. Lee can see students in any selected group.</p>
      <div className="chips">
        {groups.map((g) => (
          <button
            key={g}
            aria-pressed={selected.includes(g)}
            onClick={() =>
              set(
                selected.includes(g)
                  ? selected.filter((x) => x !== g)
                  : [...selected, g],
              )
            }
          >
            {g}
          </button>
        ))}
      </div>
      <p>{names.length} students</p>
      {names.join(", ")}
    </section>
  );
}
export default function Teacher({ page, go, user }) {
  const [demo, changeDemo] = useState(students);
  const [notice, notify] = useState("");
  async function save(goal) {
    if (user) {
      await post("staff/goals", goal);
      await reload();
    } else {
      const names = new Set(goal.recipients.map((r) => r.username));
      changeDemo(
        demo.map((r) =>
          names.has(r.username)
            ? {
                ...r,
                goal: {
                  kind: goal.kind,
                  count: 0,
                  target: goal.target,
                  due: goal.due,
                  version: r.goal.version + 1,
                },
              }
            : r,
        ),
      );
    }
    notify(
      "Assigned " +
        goal.kind.toLowerCase() +
        " goal to " +
        goal.recipients.length +
        (goal.recipients.length === 1 ? " student." : " students."),
    );
    go("Overview");
  }
  const [data, setData] = useState(null);
  const [error, fail] = useState("");
  async function reload() {
    try {
      const r = await fetch("/api/staff");
      if (!r.ok) throw Error();
      setData(await r.json());
    } catch {
      fail("Unable to load roster. Please sign in again.");
    }
  }
  useEffect(() => {
    if (user) reload();
  }, [user]);

  const [group, filter] = useState("All groups");
  const edit = page === "Goals";
  if (error) return <p role="alert">{error}</p>;
  if (user && !data) return <p>Loading roster…</p>;
  const available = data?.roster || demo;
  const choices = data
    ? [
        ...new Set(
          available.flatMap((s) =>
            [s.section, s.level, s.room && "Homeroom " + s.room].filter(
              Boolean,
            ),
          ),
        ),
      ]
    : groups;
  const list = available.filter(
    (s) =>
      group === "All groups" ||
      (data
        ? [s.level, s.section, "Homeroom " + s.room].includes(group)
        : matches(s, group)),
  );
  return (
    <div className="teacher">
      {!user && (
        <small>
          Lead teacher preview — sample data only. Changes won’t be saved.
        </small>
      )}
      <Activity mode={page === "Questions" ? "visible" : "hidden"}>
        <Questions />
        <section className="panel between">
          <h2>Examiner assignment</h2>
          <button className="link" onClick={() => go("Examiner preview")}>
            Preview scripts <ArrowRight />
          </button>
        </section>
        <section className="panel between">
          <h2>Math surprise</h2>
          <button className="link" onClick={() => go("Bonus preview")}>
            Preview bonus <ArrowRight />
          </button>
        </section>
      </Activity>
      <Activity mode={page === "Students" ? "visible" : "hidden"}>
        {user ? (
          <Accounts {...{ data, user, reload }} />
        ) : (
          <>
            <h1>Students</h1>
            <div className="homegrid">
              <Roster />
              <Access />
            </div>
          </>
        )}
      </Activity>
      {(page === "Overview" || edit) && (
        <>
          <div className="between">
            <h1>Class overview</h1>
            <button
              className="primary"
              onClick={() => go(edit ? "Overview" : "Goals")}
            >
              <Target />
              {edit ? "Close goal editor" : "Set goal"}
            </button>
          </div>
          {edit ? (
            <Goals roster={available} save={save} />
          ) : (
            notice && <p role="status">{notice}</p>
          )}
          <section className="panel">
            <div className="between">
              <h2>
                <UsersThree />
                Winter homework
              </h2>
              <select
                aria-label="Filter by group"
                value={group}
                onChange={(e) => filter(e.target.value)}
              >
                {options(["All groups", ...choices])}
              </select>
            </div>
            <p>
              {list.length} students,{" "}
              {
                list.filter((s) => ["Complete", "On track"].includes(status(s)))
                  .length
              }{" "}
              on track or finished.
            </p>
            {user && <PracticeFlags list={list} reload={reload} />}
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Student",
                      "Homeroom",
                      "Section",
                      "Problems",
                      "Status",
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list.map((s) => (
                    <tr key={s.username || s.name}>
                      <td>{s.name}</td>
                      <td>{s.room || "—"}</td>
                      <td>{s.section || s.level || "—"}</td>
                      <td>
                        {s.goal?.target ? (
                          <>
                            <progress
                              max={s.goal.target}
                              value={s.goal.count}
                            />{" "}
                            {s.goal.count} / {s.goal.target}{" "}
                            {s.goal.kind !== "Total" && s.goal.kind}
                          </>
                        ) : (
                          s.count
                        )}
                      </td>
                      <td>{status(s)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button className="link" onClick={() => go("Students")}>
              <Plus />
              Import students
            </button>
            {user && <Estimates list={list} />}
          </section>
        </>
      )}
    </div>
  );
}

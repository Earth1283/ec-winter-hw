import React, { useState } from "react";
import { post } from "./Settings.jsx";
export function Accounts({ data, user, reload }) {
  const [raw, setRaw] = useState("");
  const [section, assign] = useState("");
  const [rows, preview] = useState([]);
  const [credentials, issue] = useState([]);
  const [message, set] = useState("");
  const [selected, select] = useState("");
  const teacher = data.teachers.find((t) => t.username === selected);
  async function submit(endpoint, body) {
    set("");
    try {
      const result = await post("staff/" + endpoint, body);
      issue(result);
      set(
        result.length
          ? "Distribute these private codes individually. They expire in 14 days and are shown only once."
          : "Access updated.",
      );
      if (endpoint === "roster") {
        preview([]);
        setRaw("");
      }
      await reload();
    } catch (err) {
      if (
        err.status === 409 &&
        !body.confirm &&
        window.confirm(err.message + "?")
      )
        return submit(endpoint, { ...body, confirm: true });
      set(err.message);
    }
  }
  function reset(username) {
    if (
      confirm(
        "Sign out @" +
          username +
          " and replace their password with a new activation code?",
      )
    )
      submit("reset", { username });
  }
  function check() {
    const seen = new Set(data.roster.map((r) => r.name.toLowerCase()));
    preview(
      raw
        .trim()
        .split("\n")
        .map((line) => {
          const [name, group, ...extra] = line.split(",").map((x) => x.trim());
          const duplicate = seen.has(name.toLowerCase());
          seen.add(name.toLowerCase());
          const invalid =
            !name ||
            extra.length ||
            !group ||
            !/^([0-9]+|S\+?|H)$/.test(group) ||
            (section &&
              (!/^(H|S\+?) \d+$/.test(section) ||
                (!/^\d+$/.test(group) && !section.startsWith(group + " "))));
          return {
            line,
            invalid,
            status: invalid
              ? "Check format or section"
              : duplicate
                ? "Name match, review before adding"
                : "New student",
          };
        }),
    );
  }
  return (
    <>
      <h1>Students</h1>
      {message && <p role="status">{message}</p>}
      {credentials.length > 0 && (
        <section className="panel">
          <div className="between">
            <h2>Activation slips</h2>
            <button
              className="link"
              onClick={() => {
                issue([]);
                set("");
              }}
            >
              Dismiss
            </button>
          </div>
          {credentials.map((c) => (
            <div className="preview" key={c.username}>
              {c.name} — {c.username} <code>{c.code}</code>
            </div>
          ))}
        </section>
      )}
      <div className="homegrid">
        <section className="panel">
          <h2>Import students</h2>
          <p>Enter a name and homeroom number or level per line.</p>
          <label>
            Teaching section
            <input
              value={section}
              placeholder="Optional, e.g. S+ 2"
              onChange={(e) => {
                assign(e.target.value);
                preview([]);
              }}
            />
          </label>
          <textarea
            aria-label="Roster"
            rows={6}
            placeholder={"Ari Park, 301\nTaylor Liu, S+"}
            value={raw}
            onChange={(e) => {
              setRaw(e.target.value);
              preview([]);
            }}
          />
          <button className="link" disabled={!raw.trim()} onClick={check}>
            Review matches
          </button>
          {rows.map((r, i) => (
            <p key={i}>
              {r.line} — {r.status}
            </p>
          ))}
          {!!rows.length && (
            <button
              className="primary"
              disabled={rows.some((r) => r.invalid)}
              onClick={() => submit("roster", { raw, section })}
            >
              Create accounts
            </button>
          )}
        </section>
        <section className="panel">
          {user.role === "lead" ? (
            <>
              <h2>Teacher access</h2>
              <select
                aria-label="Teacher"
                value={selected}
                onChange={(e) => select(e.target.value)}
              >
                <option value="">New teacher</option>
                {data.teachers.map((t) => (
                  <option value={t.username} key={t.username}>
                    {t.name} (@{t.username})
                  </option>
                ))}
              </select>
              <form
                key={selected}
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget);
                  submit("teachers", {
                    username: selected,
                    name: form.get("name"),
                    groups: form
                      .get("groups")
                      .split(",")
                      .map((x) => x.trim())
                      .filter(Boolean),
                  });
                }}
              >
                {!teacher && (
                  <label>
                    Teacher name
                    <input name="name" required />
                  </label>
                )}
                <label>
                  Groups, separated by commas
                  <input
                    name="groups"
                    placeholder="S 3, S+ 2, Homeroom 301, H"
                    defaultValue={teacher?.groups.join(", ")}
                  />
                </label>
                <p>Each group grants access to all its students.</p>
                <button className="primary">
                  {teacher ? "Save access" : "Create teacher"}
                </button>
              </form>
              {teacher && (
                <button className="link" onClick={() => reset(selected)}>
                  Reset teacher password
                </button>
              )}
            </>
          ) : (
            <p>Assigned groups — {data.groups.join(", ") || "None"}</p>
          )}
          <p>Student accounts</p>
          {data.roster.map((r) => (
            <div className="between preview" key={r.username}>
              <span>
                {r.name} (@{r.username})
              </span>
              <button className="link" onClick={() => reset(r.username)}>
                Reset password
              </button>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

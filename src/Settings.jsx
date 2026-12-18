import React, { useState } from "react";
import { Moon, Sun, Desktop } from "@phosphor-icons/react";
export async function post(path, body = {}) {
  const r = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (r.status === 401 && !path.startsWith("auth/")) location.reload();
  if (!r.ok) throw Object.assign(Error(await r.text()), { status: r.status });
  return r.status === 204 ? null : r.json();
}
const choices = {
  saver: ["Auto", "On", "Off"],
  theme: ["System", "Light", "Dark"],
  size: ["Standard", "Large", "Extra large"],
  font: ["Serif", "Sans serif"],
  motion: ["System", "Reduced"],
  spacing: ["Normal", "Relaxed"],
  problems: ["20", "40", "60"],
};
function Picker({ name, label }) {
  const [selected, set] = useState(
    document.documentElement.dataset[name] || choices[name][0],
  );
  return (
    <div className="pref">
      <strong>{label}</strong>
      <div className="chips">
        {choices[name].map((value, i) => {
          const Icon = name === "theme" && [Desktop, Sun, Moon][i];
          return (
            <button
              key={value}
              aria-pressed={selected === value}
              onClick={() => {
                document.documentElement.dataset[name] = value;
                set(value);
                try {
                  localStorage.setItem("ec." + name, value);
                } catch {}
              }}
            >
              {Icon && <Icon />}
              {value}
            </button>
          );
        })}
      </div>
    </div>
  );
}
export function Settings({ user, go }) {
  return (
    <>
      <h1>Settings</h1>
      <div className="homegrid">
        <section className="panel">
          <h2>Appearance</h2>
          <p>Preferences apply on this device.</p>
          <Picker name="theme" label="Theme" />
          <Picker name="motion" label="Motion" />
          <Picker name="saver" label="Data Saver" />
          <p>
            Skips the illustration and uses device fonts. Auto follows your
            browser’s data-saving or slow connection signal.
          </p>
          <Picker name="size" label="Reading size" />
          <Picker name="font" label="Passage font" />
          <Picker name="spacing" label="Line spacing" />
          <div className="rich preview">
            The first snow fell just as the library opened. By noon, the path
            had disappeared.
          </div>
        </section>
        <section className="panel login">
          <h2>{user ? user.name : "Preview account"}</h2>
          {(!user || user.role === "student") && (
            <Picker name="problems" label="Default session length" />
          )}
          {user ? (
            <>
              <p>@{user.username}</p>
              <Auth mode="change" go={go} />
            </>
          ) : (
            <>
              <p>Sign in to save practice across devices.</p>
              <button className="primary" onClick={() => go("Sign in")}>
                Sign in
              </button>
            </>
          )}
        </section>
      </div>
    </>
  );
}
export function Auth({ mode, go }) {
  const [message, set] = useState("");
  const [pending, wait] = useState(false);
  const change = mode === "change",
    activate = mode === "activate";
  const title = change
    ? "Change password"
    : activate
      ? "Activate account"
      : "Sign in";
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    wait(true);
    set("");
    try {
      const user = await post(
        "auth/" + mode,
        Object.fromEntries(new FormData(form)),
      );
      if (change) {
        form.reset();
        set("Password updated. Other sessions have been signed out.");
      } else {
        try {
          localStorage.setItem("ec.session", String(Date.now()));
        } catch {}
        history.replaceState(
          null,
          "",
          user.role === "student" ? "/" : "/#teacher",
        );
        location.reload();
      }
    } catch (err) {
      set(err.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className={change ? "" : "panel login"}>
      {change ? <h2>{title}</h2> : <h1>{title}</h1>}
      <form onSubmit={submit}>
        {change ? (
          <label>
            Current password
            <input
              type="password"
              name="current"
              autoComplete="current-password"
              required
            />
          </label>
        ) : (
          <label>
            Username
            <input name="username" autoComplete="username" required />
          </label>
        )}
        {activate && (
          <label>
            Activation code
            <input name="code" autoComplete="one-time-code" required />
          </label>
        )}
        <label>
          {change || activate
            ? "New password (at least 10 characters)"
            : "Password"}
          <input
            type="password"
            name="password"
            minLength={10}
            maxLength={256}
            autoComplete={
              activate || change ? "new-password" : "current-password"
            }
            required
          />
        </label>
        {message && <p role="status">{message}</p>}
        <button disabled={pending} className="primary">
          {title}
        </button>
      </form>
      {!change && (
        <button
          className="link"
          onClick={() => go(activate ? "Sign in" : "Activate")}
        >
          {activate ? "Back to sign in" : "Activate with a code"}
        </button>
      )}
    </section>
  );
}

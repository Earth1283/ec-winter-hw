import { production, privateDir as folder } from "./config.js";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";

fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(path.join(folder, "english.sqlite"));
db.exec(`PRAGMA journal_mode=WAL;
PRAGMA synchronous=NORMAL;
PRAGMA foreign_keys=ON;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS users(
 id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('lead','teacher','student')),
 password TEXT, code TEXT, expires INTEGER, room TEXT, level TEXT, section TEXT,
 groups_json TEXT NOT NULL DEFAULT '[]',
 practice TEXT NOT NULL DEFAULT '{"history":[],"saved":[],"active":null}'
);
CREATE TABLE IF NOT EXISTS goals(
 user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 kind TEXT NOT NULL, target INTEGER, due TEXT, assigned INTEGER NOT NULL,
 version INTEGER NOT NULL, teacher_id INTEGER NOT NULL REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS sessions(
 hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS user_sessions ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires);
CREATE INDEX IF NOT EXISTS users_role ON users(role);`);
const statements = new Map();
const sql = (s) => {
  let stmt = statements.get(s);
  if (!stmt) {
    stmt = db.prepare(s);
    statements.set(s, stmt);
  }
  return stmt;
};
const random = () => randomBytes(24).toString("base64url");
const digest = (value) => createHash("sha256").update(value).digest("hex");
const day = 86400000;
const usernameOf = (name) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ".")
    .replace(/^\.|\.$/g, "");
const derive = promisify(scrypt);
let hashing = 0;
const hashQueue = [];
async function deriveLimited(password, salt, p) {
  if (hashing >= 2) await new Promise((resolve) => hashQueue.push(resolve));
  hashing++;
  try {
    return await derive(password, salt, 64, {
      N: 32768,
      r: 8,
      p,
      maxmem: 64 * 1024 * 1024,
    });
  } finally {
    hashing--;
    hashQueue.shift()?.();
  }
}
async function hashed(password, salt = random()) {
  const key = await deriveLimited(password, salt, 1);
  return "v2:" + salt + ":" + key.toString("hex");
}
async function verify(password, stored) {
  if (!stored) {
    await deriveLimited(password, random(), 1);
    return false;
  }
  const parts = stored.split(":");
  const v2 = parts[0] === "v2";
  const salt = v2 ? parts[1] : parts[0];
  const key = await deriveLimited(password, salt, v2 ? 1 : 3);
  const candidate = (v2 ? "v2:" : "") + salt + ":" + key.toString("hex");
  const a = Buffer.from(stored);
  const b = Buffer.from(candidate);
  return a.length === b.length && timingSafeEqual(a, b);
}
function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const value = fn();
    db.exec("COMMIT");
    return value;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
function create(
  name,
  role,
  room = null,
  level = null,
  section = null,
  groups = [],
) {
  const base = usernameOf(name) || "student";
  let username = base;
  for (
    let i = 2;
    sql("SELECT 1 FROM users WHERE username=?").get(username);
    i++
  )
    username = base + i;
  const code = randomBytes(12).toString("hex");
  sql(
    "INSERT INTO users(username,name,role,code,expires,room,level,section,groups_json) VALUES(?,?,?,?,?,?,?,?,?)",
  ).run(
    username,
    name,
    role,
    digest(code),
    Date.now() + 14 * day,
    room,
    level,
    section,
    JSON.stringify(groups),
  );
  return { name, username, code };
}
const bootstrap = path.join(folder, "lead-activation.txt");
if (!sql("SELECT 1 FROM users WHERE role='lead'").get()) {
  transaction(() => {
    const { code } = create("Lead", "lead");
    fs.writeFileSync(
      bootstrap,
      "Username: lead\nActivation code: " + code + "\n",
      { mode: 0o600, flag: "wx" },
    );
  });
  console.log("Initial lead credentials written to", bootstrap);
}
const profile = ({ name, username, role }) => ({ name, username, role });
const scopes = (u) => JSON.parse(u.groups_json);
const groupsFor = (u) =>
  [u.level, u.section, u.room && "Homeroom " + u.room].filter(Boolean);
const scopeSet = (u) => new Set(scopes(u));
const visibleWith = (role, allowed, u) =>
  role === "lead" || groupsFor(u).some((g) => allowed.has(g));
const visible = (teacher, u) =>
  teacher.role === "lead" || visibleWith(teacher.role, scopeSet(teacher), u);
const error = (res, message, status = 400) => res.status(status).send(message);
const attempts = new Map();
function limited(req) {
  // Many students may share one public IP at school.
  const now = Date.now();
  function over(key, cap) {
    if ((attempts.get(key)?.until || 0) <= now)
      attempts.set(key, { until: now + 60000, n: 0 });
    return ++attempts.get(key).n > cap;
  }
  const username =
    req.user?.username && req.params.mode === "change"
      ? req.user.username
      : String(req.body.username).trim().toLowerCase();
  return over(req.ip, 300) || over(req.ip + "/" + digest(username), 15);
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
  sql("DELETE FROM sessions WHERE expires<?").run(now);
}, 60000).unref();
const sessionName = production ? "__Host-ec_session" : "ec_session";
const cookie = {
  httpOnly: true,
  sameSite: "lax",
  secure: production || process.env.SECURE_COOKIES === "1",
  path: "/",
};
function revoke(req) {
  if (req.sessionHash)
    sql("DELETE FROM sessions WHERE hash=?").run(req.sessionHash);
}
function issue(req, res, id) {
  revoke(req);
  const token = random();
  sql("INSERT INTO sessions VALUES(?,?,?)").run(
    digest(token),
    id,
    Date.now() + 7 * day,
  );
  res.cookie(sessionName, token, { ...cookie, maxAge: 7 * day });
}
const staffCache = new Map();
export function loadPractice(user) {
  const row = sql("SELECT practice FROM users WHERE id=?").get(user.id);
  return JSON.parse(row.practice);
}
export function savePractice(user, practice) {
  sql("UPDATE users SET practice=? WHERE id=?").run(
    JSON.stringify(practice),
    user.id,
  );
  staffCache.delete(user.id);
}
function goalWindow(goal, now = Date.now()) {
  const { assigned } = goal;
  const end = goal.due ? Date.parse(goal.due + "T00:00:00Z") + day : Infinity;
  const reference = new Date(Math.min(end - 1, now));
  reference.setUTCHours(0, 0, 0, 0);
  if (goal.kind === "Weekly")
    reference.setUTCDate(
      reference.getUTCDate() - ((reference.getUTCDay() + 6) % 7),
    );
  const start =
    goal.kind === "Weekly" || goal.kind === "Daily"
      ? Math.max(assigned, reference.getTime())
      : assigned;
  return { start, end };
}
function countGoalFromPractice(goal, practice, now = Date.now()) {
  const { start, end } = goalWindow(goal, now);
  let count = 0;
  if (practice.active) {
    for (const a of practice.active.answers) {
      if (a.time >= start && a.time < end) count++;
    }
  }
  for (const h of practice.history) {
    const answers = h.answers;
    if (!answers.length) continue;
    const lastTime = answers[answers.length - 1].time;
    if (h.time < start && lastTime < start) break;
    if (lastTime < start) continue;
    for (const a of answers) {
      if (a.time >= start && a.time < end) count++;
    }
  }
  return count;
}
function extractAnswerTimes(practice) {
  let total = practice.active?.answers.length || 0;
  for (const h of practice.history) total += h.answers.length;
  const times = new Float64Array(total);
  let idx = 0;
  if (practice.active) {
    for (const a of practice.active.answers) {
      times[idx++] = Number.isFinite(a.time) ? a.time : NaN;
    }
  }
  for (const h of practice.history) {
    for (const a of h.answers) {
      times[idx++] = Number.isFinite(a.time) ? a.time : NaN;
    }
  }
  return times;
}
function countGoalFromTimes(goal, times, now = Date.now()) {
  const { start, end } = goalWindow(goal, now);
  let count = 0;
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    if (t >= start && t < end) count++;
  }
  return count;
}
export function goalFor(user, practice) {
  if (user?.role !== "student") return undefined;
  const goal = sql(
    "SELECT kind,target,due,assigned,version FROM goals WHERE user_id=?",
  ).get(user.id);
  if (!goal) return null;
  return { ...goal, count: countGoalFromPractice(goal, practice) };
}

export function accounts(app, practiceReport) {
  app.use("/api", (req, res, next) => {
    if (
      req.method === "POST" &&
      (!req.is("application/json") ||
        req.get("sec-fetch-site") === "cross-site")
    )
      return res.sendStatus(403);
    const token = req.headers.cookie
      ?.split(/;\s*/)
      .find((pair) => pair.startsWith(sessionName + "="))
      ?.slice(sessionName.length + 1);
    if (token) {
      req.sessionHash = digest(token);
      req.user = sql(
        "SELECT u.id,u.username,u.name,u.role,u.password,u.code,u.expires,u.room,u.level,u.section,u.groups_json FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.hash=? AND s.expires>?",
      ).get(req.sessionHash, Date.now());
      if (req.user) res.locals.profile = profile(req.user);
    }
    next();
  });
  app.post("/api/logout", (req, res) => {
    revoke(req);
    res.clearCookie(sessionName, cookie);
    if (!production) res.clearCookie("ecdraft");
    res.sendStatus(204);
  });
  app.post("/api/auth/:mode", async (req, res) => {
    const { mode } = req.params;
    const { username, password, code, current } = req.body;
    if (limited(req))
      return error(res, "Too many attempts. Try again in a minute.", 429);
    if (
      typeof password !== "string" ||
      password.length < 10 ||
      password.length > 256
    )
      return error(res, "Use a password of 10 to 256 characters.");
    const u =
      mode === "change"
        ? req.user
        : sql("SELECT * FROM users WHERE username=?").get(
            String(username).trim().toLowerCase(),
          );
    const denied = () =>
      error(
        res,
        "Check your credentials or request a new activation code.",
        401,
      );
    if (mode === "activate") {
      if (
        !u?.code ||
        u.code !== digest(String(code).trim()) ||
        u.expires < Date.now()
      )
        return denied();
      const hash = await hashed(password);
      if (
        !sql(
          "UPDATE users SET password=?,code=NULL,expires=NULL WHERE id=? AND code=? AND expires>?",
        ).run(hash, u.id, u.code, Date.now()).changes
      )
        return denied();
      if (u.role === "lead") fs.rmSync(bootstrap, { force: true });
    } else if (mode === "change") {
      if (
        !u ||
        typeof current !== "string" ||
        !(await verify(current, u.password))
      )
        return denied();
      const hash = await hashed(password);
      if (
        !sql("UPDATE users SET password=? WHERE id=? AND password=?").run(
          hash,
          u.id,
          u.password,
        ).changes
      )
        return denied();
    } else if (mode === "login") {
      if (
        !(await verify(password, u?.password)) ||
        !sql("SELECT 1 FROM users WHERE id=? AND password=?").get(
          u.id,
          u.password,
        )
      )
        return denied();
    } else return res.sendStatus(404);
    if (mode !== "login") sql("DELETE FROM sessions WHERE user_id=?").run(u.id);
    issue(req, res, u.id);
    res.json(profile(u));
  });
  if (production)
    app.use("/api", (req, res, next) => {
      if (req.user) return next();
      if (req.method === "GET" && req.path === "/state")
        return res.json({ signInRequired: true });
      return error(res, "Please sign in again.", 401);
    });
  app.use("/api/staff", (req, res, next) => {
    if (!["lead", "teacher"].includes(req.user?.role))
      return res.sendStatus(403);
    next();
  });
  app.get("/api/staff", (req, res) => {
    const now = Date.now();
    const rows = sql(
      "SELECT u.id,u.name,u.username,u.room,u.section,u.level,g.kind,g.target,g.due,g.assigned,g.version FROM users u LEFT JOIN goals g ON g.user_id=u.id WHERE u.role='student' AND (? = 1 OR EXISTS (SELECT 1 FROM json_each(?) j WHERE j.value = u.level OR j.value = u.section OR (u.room IS NOT NULL AND u.room != '' AND j.value = 'Homeroom ' || u.room)))",
    ).all(req.user.role === "lead" ? 1 : 0, req.user.groups_json);
    const roster = rows.map((row) => {
      let summary = staffCache.get(row.id);
      if (!summary || summary.level !== row.level) {
        const s = JSON.parse(
          sql("SELECT practice FROM users WHERE id=?").get(row.id).practice,
        );
        summary = {
          level: row.level,
          reviewFlag: s.reviewFlag?.reviewed ? undefined : s.reviewFlag,
          irt: practiceReport(s, row.level),
          count:
            s.history.reduce((sum, h) => sum + h.size, 0) +
            (s.active?.answers.length || 0),
          answerTimes: extractAnswerTimes(s),
        };
        if (staffCache.size >= 5000 && !staffCache.has(row.id))
          staffCache.delete(staffCache.keys().next().value);
        staffCache.set(row.id, summary);
      }
      const goal =
        row.kind === null
          ? null
          : {
              kind: row.kind,
              target: row.target,
              due: row.due,
              assigned: row.assigned,
              version: row.version,
              count: countGoalFromTimes(row, summary.answerTimes, now),
            };
      return {
        name: row.name,
        username: row.username,
        room: row.room,
        section: row.section,
        level: row.level,
        reviewFlag: summary.reviewFlag,
        irt: summary.irt,
        goal,
        count: summary.count,
      };
    });
    const teachers =
      req.user.role === "lead"
        ? sql(
            "SELECT name,username,groups_json FROM users WHERE role='teacher'",
          )
            .all()
            .map((u) => ({
              ...profile({ ...u, role: "teacher" }),
              groups: scopes(u),
            }))
        : [];
    res.json({ roster, teachers, groups: scopes(req.user) });
  });
  app.post("/api/staff/review", (req, res) => {
    const row = sql(
      "SELECT id,room,level,section,practice FROM users WHERE role='student' AND username=?",
    ).get(String(req.body.username));
    if (!row || !visible(req.user, row)) return res.sendStatus(403);
    const practice = JSON.parse(row.practice);
    if (!practice.reviewFlag || practice.reviewFlag.id !== req.body.id)
      return error(res, "This flag changed. Refresh to review it.", 409);
    practice.reviewFlag.reviewed = true;
    savePractice(row, practice);
    res.sendStatus(204);
  });
  app.post("/api/staff/goals", (req, res) => {
    const { kind, target, due, recipients, replace } = req.body;
    const open = kind === "Open practice";
    if (
      !["Open practice", "Total", "Weekly", "Daily"].includes(kind) ||
      !Array.isArray(recipients) ||
      !recipients.length ||
      recipients.some((r) => typeof r?.username !== "string")
    )
      return error(res, "Select at least one student.");
    if (
      !open &&
      (!Number.isInteger(target) ||
        target < 1 ||
        target > 1845 ||
        typeof due !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(due) ||
        !Number.isFinite(Date.parse(due)) ||
        new Date(due).toISOString().slice(0, 10) !== due ||
        due < new Date().toISOString().slice(0, 10))
    )
      return error(res, "Check the target and due date.");
    const users = new Map();
    const lookup = sql(
      "SELECT u.id,u.level,u.room,u.section,g.version FROM users u LEFT JOIN goals g ON u.id=g.user_id WHERE u.username=? AND u.role='student'",
    );
    const allowed = scopeSet(req.user);
    for (const r of recipients) {
      const row = lookup.get(r.username);
      if (!row || !visibleWith(req.user.role, allowed, row))
        return res.sendStatus(403);
      if ((row.version || 0) !== r.version || (row.version && !replace))
        return error(
          res,
          "A goal has changed. Refresh and review the current goals.",
          409,
        );
      users.set(row.id, row);
    }
    const save = sql(
      "INSERT OR REPLACE INTO goals(user_id,kind,target,due,assigned,version,teacher_id) VALUES(?,?,?,?,?,?,?)",
    );
    const now = Date.now();
    transaction(() => {
      for (const { id, version } of users.values())
        save.run(
          id,
          kind,
          open ? null : target,
          open ? null : due,
          now,
          (version || 0) + 1,
          req.user.id,
        );
    });
    res.json({ count: users.size });
  });
  app.post("/api/staff/teachers", (req, res) => {
    if (req.user.role !== "lead") return res.sendStatus(403);
    const { name, groups, username } = req.body;
    if (
      !Array.isArray(groups) ||
      !groups.every(
        (g) =>
          typeof g === "string" && /^(Homeroom \d+|(H|S\+?)( \d+)?)$/.test(g),
      )
    )
      return error(res, "Check the teacher groups.");
    if (username) {
      sql(
        "UPDATE users SET groups_json=? WHERE username=? AND role='teacher'",
      ).run(JSON.stringify(groups), username);
      return res.json([]);
    }
    if (typeof name !== "string" || !name.trim() || name.length > 100)
      return error(res, "Enter a teacher name.");
    res.json([create(name.trim(), "teacher", null, null, null, groups)]);
  });
  app.post("/api/staff/reset", (req, res) => {
    const u = sql("SELECT * FROM users WHERE username=?").get(
      String(req.body.username),
    );
    if (
      !u ||
      u.role === "lead" ||
      (u.role === "teacher" && req.user.role !== "lead") ||
      !visible(req.user, u)
    )
      return res.sendStatus(403);
    const code = randomBytes(12).toString("hex");
    transaction(() => {
      sql("UPDATE users SET password=NULL,code=?,expires=? WHERE id=?").run(
        digest(code),
        Date.now() + 14 * day,
        u.id,
      );
      sql("DELETE FROM sessions WHERE user_id=?").run(u.id);
    });
    res.json([{ name: u.name, username: u.username, code }]);
  });
  app.post("/api/staff/roster", (req, res) => {
    const { raw, section = "", confirm } = req.body;
    if (
      typeof raw !== "string" ||
      !raw.trim() ||
      typeof section !== "string" ||
      (section && !/^(H|S\+?) \d+$/.test(section))
    )
      return error(res, "Check the roster and section.");
    const rows = raw
      .trim()
      .split("\n")
      .map((line) => {
        const [name, group, ...rest] = line.split(",").map((x) => x.trim());
        const room = /^\d+$/.test(group) ? group : null;
        const level = room ? section.split(" ")[0] || null : group;
        if (
          !name ||
          name.length > 100 ||
          rest.length ||
          (!room && !["H", "S+", "S"].includes(group)) ||
          (section && level !== section.split(" ")[0])
        )
          return null;
        return { name, room, level, section: section || null };
      });
    const allowed = scopeSet(req.user);
    if (rows.some((r) => !r || !visibleWith(req.user.role, allowed, r)))
      return error(res, "Check each row, section and your assigned groups.");
    const names = new Set(
      sql("SELECT name,room,level,section FROM users WHERE role='student'")
        .all()
        .filter((u) => visibleWith(req.user.role, allowed, u))
        .map((x) => x.name.toLowerCase()),
    );
    const duplicates = rows.filter(({ name }) => {
      const key = name.toLowerCase();
      if (names.has(key)) return true;
      names.add(key);
      return false;
    });
    if (duplicates.length && !confirm)
      return error(
        res,
        "Name matches found. Confirm separate accounts for " +
          duplicates.map((x) => x.name).join(", "),
        409,
      );
    res.json(
      transaction(() =>
        rows.map((r) => create(r.name, "student", r.room, r.level, r.section)),
      ),
    );
  });
}

export function ready() {
  return (
    sql("SELECT 1 FROM users WHERE role='lead' LIMIT 1").get() !== undefined
  );
}
export function closeDatabase() {
  db.close();
}

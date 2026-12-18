import { production, privateDir as folder } from "./config.js";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";

fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(path.join(folder, "english.sqlite"));
db.exec(`PRAGMA journal_mode=WAL;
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
CREATE INDEX IF NOT EXISTS user_sessions ON sessions(user_id);`);
const sql = (s) => db.prepare(s);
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
async function hashed(password, salt = random()) {
  const key = await derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
  return salt + ":" + key.toString("hex");
}
async function verify(password, stored) {
  const candidate = await hashed(password, stored?.split(":")[0]);
  return (
    !!stored && timingSafeEqual(Buffer.from(stored), Buffer.from(candidate))
  );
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
const visible = (teacher, u) =>
  teacher.role === "lead" ||
  groupsFor(u).some((g) => scopes(teacher).includes(g));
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
  for (const [k, v] of attempts) if (v.until < Date.now()) attempts.delete(k);
  sql("DELETE FROM sessions WHERE expires<?").run(Date.now());
}, 60000).unref();
const sessionName = production ? "__Host-ec_session" : "ec_session";
const cookie = {
  httpOnly: true,
  sameSite: "lax",
  secure: production || process.env.SECURE_COOKIES === "1",
  path: "/",
};
function revoke(req) {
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
export function savePractice(user, practice) {
  sql("UPDATE users SET practice=? WHERE id=?").run(
    JSON.stringify(practice),
    user.id,
  );
}
export function goalFor(user, practice) {
  if (user?.role !== "student") return undefined;
  const goal = sql(
    "SELECT kind,target,due,assigned,version FROM goals WHERE user_id=?",
  ).get(user.id);
  if (!goal) return null;
  const { assigned } = goal;
  const result = { ...goal };
  const today = new Date();
  const end = goal.due ? Date.parse(goal.due + "T00:00:00Z") + day : Infinity;
  const reference = new Date(Math.min(end - 1, today.getTime()));
  reference.setUTCHours(0, 0, 0, 0);
  if (goal.kind === "Weekly")
    reference.setUTCDate(
      reference.getUTCDate() - ((reference.getUTCDay() + 6) % 7),
    );
  const start = ["Weekly", "Daily"].includes(goal.kind)
    ? Math.max(assigned, reference.getTime())
    : assigned;
  result.count = [
    ...practice.history,
    ...(practice.active ? [practice.active] : []),
  ].reduce(
    (count, h) =>
      count + h.answers.filter((a) => a.time >= start && a.time < end).length,
    0,
  );
  return result;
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
    req.sessionHash = digest(token || "");
    req.user = sql(
      "SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.hash=? AND s.expires>?",
    ).get(req.sessionHash, Date.now());
    if (req.user) res.locals.profile = profile(req.user);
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
    const roster = sql(
      "SELECT id,name,username,room,section,level,practice FROM users WHERE role='student'",
    )
      .all()
      .filter((u) => visible(req.user, u))
      .map(({ id, practice, ...u }) => {
        const s = JSON.parse(practice);
        return {
          ...u,
          reviewFlag: s.reviewFlag?.reviewed ? undefined : s.reviewFlag,
          irt: practiceReport(s, u.level),
          goal: goalFor({ id, role: "student" }, s),
          count:
            s.history.reduce((sum, h) => sum + h.size, 0) +
            (s.active?.answers.length || 0),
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
    for (const r of recipients) {
      const row = lookup.get(r.username);
      if (!row || !visible(req.user, row)) return res.sendStatus(403);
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
    if (rows.some((r) => !r || !visible(req.user, r)))
      return error(res, "Check each row, section and your assigned groups.");
    const names = new Set(
      sql("SELECT name,room,level,section FROM users WHERE role='student'")
        .all()
        .filter((u) => visible(req.user, u))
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

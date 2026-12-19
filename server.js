import { archive, host, port, production } from "./config.js";
import { activeBonus } from "./bonus.js";
import { pickProblem, topics } from "./math-bank.js";
import { recordResponse } from "./practice-review.js";
import compression from "compression";
import { draw, report } from "./irt.js";
import {
  accounts,
  goalFor,
  loadPractice,
  savePractice,
  closeDatabase,
  ready,
} from "./accounts.js";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { randomUUID, createHash } from "node:crypto";
import {
  gzipSync,
  brotliCompressSync,
  constants as zlibConstants,
} from "node:zlib";

if (!fs.existsSync(archive))
  throw Error("Missing English archive. Run npm run bundle or set EC_ARCHIVE.");
if (!fs.existsSync("dist/index.html"))
  throw Error("Missing client assets. Run npm run build.");
const bank = new Map();
{
  const seen = new Set();
  for (const line of fs.readFileSync(archive, "utf8").trim().split("\n")) {
    const q = JSON.parse(line);
    if (q.section !== "reading_and_writing") continue;
    const fingerprint = [
      q.stimulus_text,
      q.stem_text,
      ...q.choices.map((c) => c.content_text).sort(),
    ]
      .join("")
      .replace(/\s/g, "");
    if (seen.has(fingerprint)) continue;
    seen.add(fingerprint);
    if (!Number.isInteger(q.score_band) || q.score_band < 1 || q.score_band > 7)
      throw Error("Missing IRT band for " + q.id);
    bank.set(q.id, {
      id: q.id,
      score_band: q.score_band,
      skill: q.skill,
      skillLower: q.skill.toLowerCase(),
      passage: q.stimulus_html,
      stem: q.stem_html,
      choices: q.choices.map((c) => c.content_html),
      key: q.answer_key.correct_answers[0],
      explanation: q.answer_key.rationale_html,
    });
  }
}
if (!bank.size || (!production && bank.size < 80))
  throw Error("Insufficient English questions for this mode.");
const app = express();
app.disable("x-powered-by");
app.get("/healthz", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.sendStatus(ready() ? 200 : 503);
});
if (production) {
  app.set("trust proxy", "loopback");
  // Allow just the pre-paint theme and Data Saver bootstrap from our build.
  const bootstrap = fs
    .readFileSync("dist/index.html", "utf8")
    .match(/<script>([\s\S]*?)<\/script>/)?.[1];
  if (!bootstrap)
    throw Error("Missing settings bootstrap. Rebuild the client.");
  const hash = createHash("sha256").update(bootstrap).digest("base64");
  app.use((req, res, next) => {
    if (!req.secure) return res.status(400).send("Use the HTTPS proxy.");
    res.set({
      "Content-Security-Policy": `default-src 'self'; script-src 'self' 'sha256-${hash}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
      "Strict-Transport-Security": "max-age=31536000",
    });
    next();
  });
}
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
const assetCache = new Map();
for (const name of fs.readdirSync("dist/assets")) {
  const ext = path.extname(name);
  if (ext !== ".js" && ext !== ".css") continue;
  const raw = fs.readFileSync(path.join("dist/assets", name));
  assetCache.set("/" + name, {
    type:
      ext === ".js"
        ? "application/javascript; charset=utf-8"
        : "text/css; charset=utf-8",
    gz: gzipSync(raw),
    gzTag: `"gz-${name}"`,
    br: brotliCompressSync(raw, {
      params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 6 },
    }),
    brTag: `"br-${name}"`,
  });
}
app.use("/assets", (req, res, next) => {
  if ((req.method !== "GET" && req.method !== "HEAD") || req.headers.range)
    return next();
  const asset = assetCache.get(req.path);
  if (!asset) return next();
  const accept = String(req.headers["accept-encoding"] || "");
  let enc, buf, etag;
  if (/\bbr\b/i.test(accept)) {
    enc = "br";
    buf = asset.br;
    etag = asset.brTag;
  } else if (/\bgzip\b/i.test(accept)) {
    enc = "gzip";
    buf = asset.gz;
    etag = asset.gzTag;
  } else {
    return next();
  }
  res.set({
    "Content-Type": asset.type,
    "Content-Encoding": enc,
    Vary: "Accept-Encoding",
    "Cache-Control": "public, max-age=31536000, immutable",
    ETag: etag,
  });
  if (req.headers["if-none-match"] === etag) return res.status(304).end();
  res.set("Content-Length", String(buf.length));
  return req.method === "HEAD" ? res.end() : res.end(buf);
});
app.use(
  "/assets",
  express.static("dist/assets", { immutable: true, maxAge: "1y" }),
);
app.use(compression({ threshold: 512 }));
const distStatic = express.static("dist");
app.use((req, res, next) => {
  if (req.path === "/api" || req.path.startsWith("/api/")) return next();
  distStatic(req, res, next);
});
app.use(
  ["/api/staff/roster", "/api/staff/goals"],
  express.json({ limit: "2mb" }),
);
app.use(express.json({ limit: "5kb" }));
app.use("/api", (req, res, next) => {
  if (req.method === "POST" && (!req.body || Array.isArray(req.body)))
    return res.status(400).send("Send a JSON object.");
  next();
});
accounts(app, (practice, level) => report(practice, bank, level));
const demos = new Map();
function seed() {
  const ids = [...bank.keys()];
  const history = [20, 40, 20].map((size, index) => {
    const answers = Array.from({ length: size }, (_, i) => {
      const id = ids.shift();
      const key = bank.get(id).key;
      const correct = i >= [2, 7, 5][index];
      return { id, correct, choice: correct ? key : key === "A" ? "B" : "A" };
    });
    return { answers, size, time: Date.now() - [1, 3, 5][index] * 86400000 };
  });
  return { history, saved: [history[0].answers[1].id], active: null };
}
const details = (id, answer) => {
  const q = bank.get(id);
  const item = {
    id,
    skill: q.skill,
    passage: q.passage,
    stem: q.stem,
    choices: q.choices,
  };
  if (answer)
    Object.assign(item, answer, {
      key: q.key,
      explanation: q.explanation,
    });
  return item;
};
function snapshot(s) {
  const { history, saved, active } = s;
  return {
    revision: s.revision ?? null,
    bonus: activeBonus(active, history),
    history,
    saved,
    active: active && { ...active, item: details(active.id, active.feedback) },
    skills: Object.fromEntries(
      [...history, ...(active ? [active] : [])].flatMap((h) =>
        h.answers.map((a) => [a.id, bank.get(a.id).skill]),
      ),
    ),
  };
}
app.get("/api/bonus/preview", (req, res) => {
  if (req.user?.role === "student") return res.sendStatus(403);
  const { topic } = req.query;
  if (!topics.includes(topic)) return res.sendStatus(400);
  res.json(pickProblem(randomUUID(), topic));
});
app.use("/api", (req, res, next) => {
  if (req.user) {
    if (req.user.role !== "student" && req.path !== "/state")
      return res.sendStatus(403);
    req.practice =
      req.user.role === "student"
        ? loadPractice(req.user)
        : { history: [], saved: [], active: null };
    return next();
  }
  const cookie = req.headers.cookie?.match(/(?:^|; )ecdraft=([a-f0-9-]+)/)?.[1];
  let demo = demos.get(cookie);
  if (!demo) {
    if (req.method !== "GET") return res.sendStatus(409);
    const id = randomUUID();
    if (demos.size >= 500) demos.delete(demos.keys().next().value);
    demos.set(id, (demo = seed()));
    res.cookie("ecdraft", id, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 86400000 * 7,
    });
  }
  req.practice = demo;
  next();
});
app.get("/api/state", (req, res) =>
  res.json({
    ...snapshot(req.practice),
    goal: goalFor(req.user, req.practice),
    user: res.locals.profile,
  }),
);
app.get("/api/bonus", (req, res) => {
  const a = req.practice.active;
  if (activeBonus(a, req.practice.history)?.script !== null)
    return res.sendStatus(403);
  res.json(pickProblem(a.id));
});
app.get("/api/review/:id", (req, res) => {
  const { active, history } = req.practice;
  const answer = [...history, ...(active ? [active] : [])]
    .flatMap((h) => h.answers)
    .find((a) => a.id === req.params.id);
  if (!answer) return res.sendStatus(404);
  res.json(details(answer.id, answer));
});
app.post("/api/practice", (req, res) => {
  const s = req.practice;
  const { action, size, id, choice } = req.body;
  const a = s.active;
  const compact = Object.hasOwn(req.body, "revision");
  const metadata = (includeGoal = true) => ({
    ...(includeGoal ? { goal: goalFor(req.user, s) } : {}),
    user: res.locals.profile,
  });
  const sync = () => res.json({ ...snapshot(s), ...metadata() });
  if (compact && req.body.revision !== (s.revision ?? null)) return sync();
  let delta;
  if (action === "start" && !a && [20, 40, 60].includes(size)) {
    const remaining =
      bank.size - s.history.reduce((n, h) => n + h.answers.length, 0);
    if (!remaining)
      return res.status(409).send("You have answered every available problem.");
    s.active = { size: Math.min(size, remaining), answers: [] };
    s.active.id = draw(s, bank, req.user?.level);
    delete s.lastFlagAt;
    delta = { type: "item", size: s.active.size, item: details(s.active.id) };
  } else if (
    action === "bookmark" &&
    ((id === a?.id && id) ||
      s.history.some((h) => h.answers.some((r) => r.id === id)) ||
      a?.answers.some((r) => r.id === id))
  ) {
    const wasSaved = s.saved.includes(id);
    s.saved = wasSaved
      ? s.saved.filter((x) => x !== id)
      : [id, ...s.saved];
    delta = { type: "bookmark", id, saved: !wasSaved };
  } else if (a && a.id === id) {
    if (
      action === "answer" &&
      !a.feedback &&
      ["A", "B", "C", "D"].includes(choice)
    ) {
      const q = bank.get(id);
      a.feedback = {
        time: Date.now(),
        id,
        choice,
        correct: choice === q.key,
      };
      a.answers.push(a.feedback);
      if (req.user) recordResponse(s, a.feedback);
      delta = {
        type: "feedback",
        answer: a.feedback,
        key: q.key,
        explanation: q.explanation,
      };
    } else if (action === "next" && a.feedback) {
      const bonus = activeBonus(a, s.history);
      if (bonus?.waitMs) {
        const seconds = Math.ceil(bonus.waitMs / 1000);
        return res
          .status(409)
          .set("Retry-After", String(seconds))
          .send("Practice resumes in " + seconds + "s.");
      }
      if (a.answers.length === a.size) {
        s.history.unshift({
          time: Date.now(),
          answers: a.answers,
          size: a.size,
        });
        s.active = null;
        delta = { type: "done", time: s.history[0].time };
      } else {
        a.id = draw(s, bank, req.user?.level);
        delete a.feedback;
        delta = { type: "item", size: a.size, item: details(a.id) };
      }
    }
  }
  if (!delta) return sync();
  if (req.user && delta.type === "item") s.issuedAt = Date.now();
  s.revision = randomUUID();
  if (req.user) savePractice(req.user, s);
  if (compact) {
    const includeGoal =
      action === "start" || delta.type === "feedback" || delta.type === "done";
    return res.json({
      revision: s.revision,
      delta,
      bonus: activeBonus(s.active, s.history),
      ...metadata(includeGoal),
    });
  }
  return sync();
});
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.status === 413) return res.status(413).send("Request too large.");
  if (err.status >= 400 && err.status < 500)
    return res.status(err.status).send("Invalid request.");
  console.error("Request failed", err.code || err.name);
  res.status(500).send("Unable to complete this request. Please try again.");
});
const server = app.listen(port, host, () =>
  console.log(
    `English C ${production ? "production" : "preview"} on ${host}:${server.address().port} with`,
    bank.size,
    "questions",
  ),
);
function shutdown() {
  server.close(() => closeDatabase());
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);

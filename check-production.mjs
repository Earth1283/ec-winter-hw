import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { once } from "node:events";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import { chromium } from "playwright";
import { testServer } from "./test-server.mjs";

const { baseURL, folder, close } = await testServer("production");
let proxy, browser;
try {
  assert.equal((await fetch(baseURL + "/healthz")).status, 200);
  assert.equal((await fetch(baseURL + "/api/state")).status, 400);
  const headers = {
    "x-forwarded-proto": "https",
    "content-type": "application/json",
  };
  const guest = await fetch(baseURL + "/api/state", { headers });
  assert.deepEqual(await guest.json(), { signInRequired: true });
  assert.equal(guest.headers.get("set-cookie"), null);
  assert.equal(guest.headers.get("cache-control"), "no-store");
  for (const route of [
    "bonus/preview?topic=Geometry",
    "staff",
    "bonus",
    "review/test",
  ])
    assert.equal(
      (await fetch(baseURL + "/api/" + route, { headers })).status,
      401,
    );
  const post = (path, body) =>
    fetch(baseURL + "/api/" + path, { method: "POST", headers, body });
  assert.equal(
    (await post("practice", '{"action":"start","size":20}')).status,
    401,
  );
  assert.equal((await post("auth/login", "{")).status, 400);
  assert.equal(
    (await post("auth/login", JSON.stringify({ username: "x".repeat(6000) })))
      .status,
    413,
  );
  for (const path of [
    "/private/lead-activation.txt",
    "/data/english.jsonl",
    "/server.js",
  ])
    assert.equal((await fetch(baseURL + path, { headers })).status, 404);

  // Exercise browser cookie and CSP behavior through a real local TLS connection.
  const key = folder + "/test.key",
    cert = folder + "/test.crt";
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=localhost",
      "-keyout",
      key,
      "-out",
      cert,
    ],
    { stdio: "ignore" },
  );
  proxy = https.createServer(
    { key: fs.readFileSync(key), cert: fs.readFileSync(cert) },
    (req, res) => {
      const upstream = http.request(
        baseURL + req.url,
        {
          method: req.method,
          headers: {
            ...req.headers,
            "x-forwarded-proto": "https",
            "x-forwarded-for": "127.0.0.1",
          },
        },
        (response) => {
          res.writeHead(response.statusCode, response.headers);
          response.pipe(res);
        },
      );
      req.pipe(upstream);
    },
  );
  proxy.listen(0, "127.0.0.1");
  await once(proxy, "listening");
  const origin = "https://127.0.0.1:" + proxy.address().port;
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--no-sandbox"],
  });
  const p = await browser.newPage({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
  });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (/Content Security Policy/i.test(m.text())) errors.push(m.text());
  });
  const response = await p.goto(origin + "/#teacher");
  assert.match(
    response.headers()["content-security-policy"],
    /frame-ancestors 'none'/,
  );
  await p.getByRole("heading", { name: "Sign in" }).waitFor();
  assert.equal(await p.locator("nav").count(), 0);
  await p.getByText("Activate with a code").click();
  const code = fs
    .readFileSync(folder + "/lead-activation.txt", "utf8")
    .trim()
    .split(" ")
    .at(-1);
  await p.getByLabel("Username").fill("lead");
  await p.getByLabel("Activation code").fill(code);
  await p.getByLabel(/New password/).fill("test-password-1234");
  await p.getByRole("button", { name: "Activate account" }).click();
  await p.getByText("Class overview").waitFor();
  const [cookie] = await p.context().cookies();
  assert.equal(cookie.name, "__Host-ec_session");
  assert.ok(cookie.secure && cookie.httpOnly && cookie.sameSite === "Lax");
  await p.goto(origin + "/#teacher/calculus/optimization");
  await p.getByRole("button", { name: "Back to English" }).waitFor();
  await p.getByRole("button", { name: "Show your work" }).click();
  await p.locator(".paperArea canvas").waitFor();
  assert.deepEqual(errors, []);
  const backupFile = execFileSync(process.execPath, ["backup.mjs"], {
    encoding: "utf8",
    env: { ...process.env, EC_PRIVATE: folder },
  }).trim();
  assert.equal(fs.statSync(backupFile).mode & 0o077, 0);
  const copy = new DatabaseSync(backupFile, { readOnly: true });
  assert.equal(copy.prepare("SELECT count(*) n FROM sessions").get().n, 0);
  assert.equal(
    copy
      .prepare(
        "SELECT count(*) n FROM users WHERE role='lead' AND password IS NOT NULL",
      )
      .get().n,
    1,
  );
  copy.close();
  assert.equal((await p.request.get(origin + "/api/staff")).status(), 200);
  assert.equal(
    (await p.request.post(origin + "/api/logout", { data: {} })).status(),
    204,
  );
  await p.reload();
  await p.getByRole("heading", { name: "Sign in" }).waitFor();
  console.log(
    "Verified production TLS proxy, sign-in gate, secure sessions, CSP, private files, online SQLite backup and teacher previews",
  );
} finally {
  await browser?.close();
  proxy?.close();
  await close();
}

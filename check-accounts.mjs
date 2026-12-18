import { archive } from "./config.js";
import { testServer } from "./test-server.mjs";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import assert from "node:assert/strict";
import { request, chromium } from "playwright";
const { folder, baseURL, start, stop, close } = await testServer();
let browser;
try {
  const db = new DatabaseSync(folder + "/english.sqlite");
  assert.equal(db.prepare("PRAGMA journal_mode").get().journal_mode, "wal");
  const code = fs
    .readFileSync(folder + "/lead-activation.txt", "utf8")
    .trim()
    .split(" ")
    .at(-1);
  const password = "example-only-password";
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--no-sandbox"],
  });
  const p = await browser.newPage();
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  await p.goto(baseURL + "/#activate");
  await p.locator("[name=username]").fill("lead");
  await p.locator("[name=code]").fill(code);
  await p.locator("[name=password]").fill(password);
  await p
    .getByRole("button", { name: "Activate account", exact: true })
    .click();
  await p.getByText("Class overview").waitFor();
  await p.getByRole("button", { name: "Import students" }).click();
  await p.getByLabel("Roster").fill("Jo Stone, 12345");
  await p.getByLabel("Teaching section").fill("S+ 2");
  await p.getByText("Review matches").click();
  await p.getByText("Create accounts").click();
  const studentCode = await p.locator("code").textContent();
  const lead = p.request;
  async function post(agent, path, data, status = 200) {
    const res = await agent.post(baseURL + "/api/" + path, { data });
    assert.equal(res.status(), status, path);
    if (status === 200) return res.json();
  }
  const [teacher] = await post(lead, "staff/teachers", {
    name: "Test Teacher",
    groups: ["S+ 2", "S 3"],
  });
  await post(lead, "staff/roster", {
    raw: "Another Student, S+",
    section: "S+ 1",
  });
  await p.reload();
  const button = (name) => p.getByRole("button", { name, exact: true }).click();
  await button("Overview");
  await button("Set goal");
  await button("Weekly");
  await button("Class");
  const input = p.getByRole("combobox", { name: "Assign to" });
  await input.fill("s+2");
  await input.press("Enter");
  await button("Student name");
  await input.fill("Jo Stne");
  await input.press("Enter");
  await p.getByText("1 student selected", { exact: true }).waitFor();
  await button("Level");
  await input.fill("S+");
  await input.press("Enter");
  await p.getByText("2 students selected", { exact: true }).waitFor();
  await input.press("Escape");
  await input.press("Control+Enter");
  await p.getByText("Assigned weekly goal to 2 students.").waitFor();
  const staff = await request.newContext({ baseURL });
  await post(staff, "auth/activate", { ...teacher, password });
  const list = await (await staff.get("/api/staff")).json();
  assert.deepEqual(
    list.roster.map((x) => x.name),
    ["Jo Stone"],
  );
  await post(staff, "staff/reset", { username: "another.student" }, 403);
  await post(staff, "staff/teachers", { name: "Other", groups: [] }, 403);
  assert.equal(list.roster[0].goal.kind, "Weekly");
  assert.equal(list.roster[0].irt, null);
  const assign = {
    kind: "Open practice",
    recipients: [{ username: "jo.stone", version: 1 }],
    replace: false,
  };
  await post(staff, "staff/goals", assign, 409);
  await post(
    staff,
    "staff/goals",
    {
      ...assign,
      replace: true,
      recipients: [
        ...assign.recipients,
        { username: "another.student", version: 1 },
      ],
    },
    403,
  );
  const student = await request.newContext({ baseURL });
  const username = "jo.stone";
  await post(student, "auth/activate", {
    username,
    password,
    code: studentCode,
  });
  await post(
    student,
    "auth/activate",
    { username, password, code: studentCode },
    401,
  );
  assert.equal((await student.get("/api/staff")).status(), 403);
  const s = await post(student, "practice", { action: "start", size: 20 });
  assert.doesNotMatch(
    JSON.stringify({ ...s, active: null }),
    /"level"|"section"|S\+ 2|12345/,
  );
  const id = s.active.id;
  await post(student, "practice", { action: "answer", id, choice: "B" });
  const results = await (await staff.get("/api/staff")).json();
  assert.equal(results.roster[0].irt.responses, 1);
  await stop();
  await start();
  const resumed = await (await staff.get("/api/staff")).json();
  assert.deepEqual(resumed.roster[0].irt, results.roster[0].irt);
  const saved = await (await student.get("/api/state")).json();
  assert.equal(saved.active.feedback.choice, "B");
  assert.doesNotMatch(
    JSON.stringify(saved),
    /"(irt|theta|score_band|level|section|difficulty|sd)":/,
  );
  assert.equal(saved.goal.count, 1);
  assert.equal(saved.goal.kind, "Weekly");
  const other = await request.newContext({ baseURL });
  await post(other, "auth/login", { username, password });
  assert.equal((await (await other.get("/api/state")).json()).active.id, id);
  await post(student, "auth/change", {
    current: password,
    password: password + "new",
  });
  assert.equal((await (await other.get("/api/state")).json()).user, undefined);
  await post(student, "logout", {}, 204);
  await post(student, "auth/login", { username, password }, 401);
  await post(student, "auth/login", { username, password: password + "new" });
  const keys = new Map(
    fs
      .readFileSync(archive, "utf8")
      .trim()
      .split("\n")
      .map((line) => {
        const q = JSON.parse(line);
        return [q.id, q.answer_key.correct_answers[0]];
      }),
  );
  assert.equal((await student.get("/api/bonus")).status(), 403);
  assert.equal(
    (await student.get("/api/bonus/preview?topic=Geometry")).status(),
    403,
  );
  const requests = [];
  const learner = await browser.newPage({
    storageState: await student.storageState(),
    viewport: { width: 390, height: 844 },
  });
  learner.setDefaultTimeout(6000);
  learner.on("pageerror", console.error);

  learner.on("request", (r) => {
    if (/katex|api\/bonus/i.test(r.url())) requests.push(r.url());
  });
  async function checkDelay(id, label) {
    const before = await (await student.get("/api/state")).json();
    assert.ok(before.bonus.waitMs > 30000 && before.bonus.waitMs <= 45000);
    const back = learner
      .getByRole("button", { name: label, exact: true })
      .first();
    await learner.getByRole("timer").first().waitFor();
    assert.equal(await back.count(), 0);
    assert.equal(
      await learner
        .getByRole("button", {
          name: /Dismiss bonus|Next problem|View summary/,
        })
        .count(),
      0,
    );
    const blocked = await student.post("/api/practice", {
      data: { action: "next", id },
    });
    assert.equal(blocked.status(), 409);
    assert.ok(Number(blocked.headers()["retry-after"]) > 0);
    const after = await (await student.get("/api/state")).json();
    assert.equal(after.revision, before.revision);
    assert.equal(after.bonus.waitMs <= before.bonus.waitMs, true);
    // Browser timers advance independently. Only the test database is aged.
    await learner.clock.fastForward(after.bonus.waitMs - 2000);
    assert.equal(await back.count(), 0);
    await learner.clock.fastForward(3000);
    await back.waitFor();
    await post(student, "practice", { action: "next", id }, 409);
    db.prepare(
      `UPDATE users SET practice=json_set(practice, '$.active.feedback.time', ?) WHERE username=?`,
    ).run(after.active.feedback.time - 45000, username);
  }
  await learner.clock.install();
  let current = saved;
  for (let i = 1; i < 20; i++) {
    const next = await post(student, "practice", {
      action: "next",
      id: current.active.id,
    });
    if (i === 19) {
      await learner.goto(baseURL + "/#practice/" + next.active.id, {
        waitUntil: "networkidle",
      });
      assert.deepEqual(requests, []);
      await learner
        .locator(".option")
        .nth("ABCD".indexOf(keys.get(next.active.id)))
        .click();
      await learner.getByRole("button", { name: "Check answer" }).click();
      await learner.getByText("Examiner assignment", { exact: true }).waitFor();
      assert.deepEqual(requests, []);
      const submit = learner.getByRole("button", { name: "Submit marks" });
      assert.ok(await submit.isDisabled());
      for (const [criterion, score] of [3, 2, 3, 1].entries()) {
        await learner
          .getByRole("group")
          .nth(criterion)
          .getByRole("radio")
          .nth(score)
          .check();
      }
      await submit.click();
      await learner.getByText("Moderation report", { exact: true }).waitFor();
      assert.equal(await learner.locator(".criterion").count(), 4);
      await learner.getByText("Revise marks").click();
      assert.equal(await learner.locator(".scores input:checked").count(), 4);
      assert.deepEqual(requests, []);
      assert.ok(
        await learner.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await checkDelay(next.active.id, "Return to practice");
      await learner
        .getByText("Return to practice", { exact: true })
        .first()
        .click();
      await learner.getByText("View summary", { exact: true }).waitFor();
    } else
      current = await post(student, "practice", {
        action: "answer",
        id: next.active.id,
        choice: keys.get(next.active.id),
      });
  }
  const final = await (await student.get("/api/state")).json();
  assert.equal(final.goal.count, 20);
  assert.doesNotMatch(
    JSON.stringify(final),
    /reviewFlag|recentPace|issuedAt|lastFlagAt/,
  );
  const flagged = await (await staff.get("/api/staff")).json();
  const flag = flagged.roster[0].reviewFlag;
  assert.ok(flag.rapid && flag.correct >= 19);
  await post(student, "staff/review", { username, id: flag.id }, 403);
  await post(staff, "staff/review", { username, id: flag.id }, 204);
  assert.equal(
    (await (await staff.get("/api/staff")).json()).roster[0].reviewFlag,
    undefined,
  );
  await post(student, "practice", { action: "next", id: final.active.id });
  current = await post(student, "practice", { action: "start", size: 20 });
  for (let i = 0; i < 20; i++) {
    const id = current.active.id;
    current = await post(student, "practice", {
      action: "answer",
      id,
      choice: keys.get(id),
    });
    if (i < 19)
      current = await post(student, "practice", { action: "next", id });
  }
  // The second session was created on a different device.
  await learner.goto("about:blank");
  await learner.goto(baseURL + "/#practice/" + current.active.id);
  await learner.locator(".bonusOptions button").first().click();
  await learner.locator(".bonusResult").waitFor();
  assert.equal(requests.filter((x) => x.endsWith("/api/bonus")).length, 1);
  assert.ok(requests.some((x) => x.includes("katex") && x.endsWith(".js")));
  await checkDelay(current.active.id, "Back to English");
  await learner.getByRole("button", { name: "Back to English" }).click();
  await learner.getByRole("button", { name: "View summary" }).click();
  await learner.getByRole("heading", { name: "Session summary" }).waitFor();
  assert.equal((await student.get("/api/staff")).status(), 403);
  assert.equal((await (await student.get("/api/state")).json()).goal.count, 40);
  console.log(
    "Verified lazy math loading, bonus dismissal, unchanged credit and staff-only review",
  );
  assert.ok(!fs.existsSync(folder + "/lead-activation.txt"));
  db.close();
  console.log(
    "Verified WAL, activation, group permissions, student privacy, restart, cross-device resume, password changes and logout",
  );
} finally {
  await browser?.close();
  await close();
}

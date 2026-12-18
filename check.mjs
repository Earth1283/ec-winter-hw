import { chromium } from "playwright";
import assert from "node:assert/strict";
const url = process.env.EC_TEST_URL || "http://localhost:9004";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
const p = await b.newPage();
p.setDefaultTimeout(4000);
p.on("pageerror", (e) => {
  console.error(e);
  process.exitCode = 1;
});
const click = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
await p.goto(url);
async function shot(name) {
  await p.waitForTimeout(500);
  assert.equal(await p.locator("header").count(), 1);
  await p.screenshot({ path: "/tmp/" + name + ".png", fullPage: true });
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
}
await shot("pc");
assert.equal(
  await p.evaluate(
    () => getComputedStyle(document.documentElement).backgroundColor,
  ),
  "rgb(250, 250, 248)",
);
await click("40");
await click("Practice 40 problems");
await shot("problem");
await p.locator(".option").first().click();
await click("Check answer");
const first = p.url();
await click("Next problem");
await p.getByText("Problem 2 of 40").waitFor();
const second = p.url();
assert.notEqual(first, second);
await p.locator(".option").nth(1).click();
await p.goBack();
await p.getByText("Review", { exact: true }).waitFor();
assert.equal(p.url(), first);
await p.goForward();
await p.locator(".option[aria-pressed=true]").waitFor();
await p.reload();
await p.getByText("Problem 2 of 40").waitFor();
assert.equal(p.url(), second);
await click("Save & exit");
await p.reload();
await click("Resume session");
await click("Save & exit");
await p.setViewportSize({ width: 390, height: 844 });
await click("Teacher view");
await shot("teacher");
await click("Set goal");
await click("Student name");
await p.getByRole("combobox", { name: "Assign to" }).fill("Ari");
await shot("picker");
await p.keyboard.press("Enter");
await p.keyboard.press("Alt+2");
await p.keyboard.press("ArrowDown");
await p.keyboard.press("Enter");
await p.locator(".tags button").nth(1).waitFor();
await p.keyboard.press("Backspace");
assert.equal(await p.locator(".tags button").count(), 1);
await p.goBack();

await click("Import students");
await p.getByLabel("Roster").fill("Ari Park, 301\nJane, S+");
await click("Review matches");
await shot("students");
await click("Questions");
await click("Load example");
await click("Preview import");
await shot("questions");
await p.goBack();
assert.match(await p.getByLabel("Roster").inputValue(), /Ari Park/);
await p.goForward();
await p.getByText("Transitions (Medium)").waitFor();
await p.reload();
await p.getByLabel("Custom questions").waitFor();
await p.context().clearCookies();
await p.goto(url);
await shot("mobile");
await click("Progress");
await shot("progress");
await click("Saved");
await p.locator(".row").first().click();
await shot("review");
await p.reload();
await click("Back");
await p.getByText("Saved problems").waitFor();
await p.goForward();
await p.getByText("Review", { exact: true }).waitFor();
await click("Home");
await p.locator(".session").first().click();
await p.reload();
await p.getByText("Session summary").waitFor();
assert.equal(await p.locator(".row .result.right").count(), 18);
assert.equal(await p.locator(".row .result.missed").count(), 2);
await shot("summary");
await p.locator(".row").first().click();
await p.getByText("Review", { exact: true }).waitFor();
await p.goBack();
await p.getByText("Session summary").waitFor();
await p.locator(".account button").first().click();
await click("Settings");
await click("Dark");
await click("Large");
await p.reload();
await p.getByText("Appearance").waitFor();
assert.equal(
  await p.evaluate(
    () => getComputedStyle(document.documentElement).colorScheme,
  ),
  "dark",
);
await click("Home");
await shot("dark");
const slow = await b.newPage();
await slow.addInitScript(() => localStorage.setItem("ec.saver", "On"));
const assets = [];
slow.on("request", (r) => {
  if (["font", "image"].includes(r.resourceType())) assets.push(r.url());
});
await slow.goto(url, { waitUntil: "networkidle" });
await slow.getByText("Winter homework", { exact: true }).waitFor();
assert.deepEqual(assets, []);
await slow.getByRole("button", { name: "Practice 20 problems" }).click();
await slow.locator(".option").first().waitFor();
const preview = await b.newPage({ viewport: { width: 390, height: 844 } });
await preview.goto(url + "/#teacher/role-reversal");
for (const play of ["Macbeth", "Hamlet", "Romeo and Juliet", "King Lear"]) {
  await preview.getByRole("heading", { name: play, exact: true }).waitFor();
  await preview.getByText("Next script").click();
}
await preview.getByText("Typed copy").click();
await preview.locator(".manuscript.typed").waitFor();
assert.ok(
  await preview.evaluate(
    () => document.documentElement.scrollWidth <= innerWidth,
  ),
);
await b.close();

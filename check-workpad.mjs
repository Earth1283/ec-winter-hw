import { chromium } from "playwright";
import assert from "node:assert/strict";
const url = process.env.EC_TEST_URL || "http://localhost:9004";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ["--no-sandbox"],
});
try {
  const p = await b.newPage({
    viewport: { width: 1180, height: 820 },
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  p.setDefaultTimeout(4000);
  const errors = [],
    loads = [];
  p.on("pageerror", (err) => {
    console.log(err.stack);
    errors.push(err.message);
  });
  p.on("request", (r) => {
    if (r.url().includes("Workpad")) loads.push(r.url());
  });
  const button = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  await p.goto(url + "/#teacher/calculus/linear-algebra", {
    waitUntil: "networkidle",
  });
  await p.locator(".verona h3").waitFor();
  assert.equal(loads.length, 0);
  await click("Show your work");
  const canvas = p.locator(".paperArea canvas");
  await canvas.waitFor();
  await p.waitForTimeout(200);
  assert.ok(loads.length > 0);
  const bounds = await canvas.boundingBox();
  console.log(bounds);
  const draw = async (x, y, u, v) => {
    await p.mouse.move(bounds.x + x, bounds.y + y);
    await p.mouse.down();
    await p.mouse.move(bounds.x + u, bounds.y + v, { steps: 8 });
    await p.mouse.up();
    await p.waitForTimeout(45);
  };
  const dot = (x, y) => canvas.click({ position: { x, y } });

  const blank = await canvas.evaluate((el) => el.toDataURL());
  await draw(100, 60, 260, 220);
  const first = await canvas.evaluate((el) => el.toDataURL());
  assert.ok(first !== blank);
  await click("Undo");
  await p.waitForTimeout(50);
  assert.ok(blank === (await canvas.evaluate((el) => el.toDataURL())));
  await click("Redo");
  await p.waitForTimeout(50);
  assert.ok(first === (await canvas.evaluate((el) => el.toDataURL())));
  await click("Eraser");
  await dot(150, 110);
  await p.waitForTimeout(50);
  assert.ok(blank === (await canvas.evaluate((el) => el.toDataURL())));
  const geo = async (name) => {
    await click("Geometry tools");
    await click(name);
  };
  await geo("Circle");
  await draw(230, 210, 350, 210);
  await geo("Triangle");
  await dot(230, 90);
  await dot(135, 284);
  await dot(325, 284);
  await geo("Protractor");
  await dot(135, 284);
  await dot(230, 90);
  await dot(325, 284);
  await geo("Ruler");
  await draw(135, 284, 325, 284);
  await click("Text");
  await dot(180, 340);
  await p.getByLabel("Label text").fill("Courtyard");
  await click("Add label");
  await p.waitForTimeout(150);
  await p.screenshot({ path: "/tmp/canvas.png", scale: "css" });
  const image = await canvas.evaluate((el) => el.toDataURL());
  await click("Close workspace");
  await click("Show your work");
  await p.waitForTimeout(150);
  assert.ok(image === (await canvas.evaluate((el) => el.toDataURL())));
  await click("Ink and paper");
  await click("Axes");
  await p.getByLabel("Pencil only for touchscreens").check();
  await click("Done");
  await click("Pen");
  const cdp = await p.context().newCDPSession(p);
  const pen = async (type, x, y, force) =>
    cdp.send("Input.dispatchMouseEvent", {
      type,
      x: bounds.x + x,
      y: bounds.y + y,
      pointerType: "pen",
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      clickCount: 1,
      force,
    });
  await pen("mousePressed", 100, 410, 0.2);
  for (let i = 1; i < 20; i++)
    await pen("mouseMoved", 100 + i * 14, 410, 0.2 + 0.04 * i);
  await pen("mouseReleased", 380, 410, 0);
  await p.waitForTimeout(100);
  const pressures = await canvas.evaluate((el) => {
    const ctx = el.getContext("2d");
    return [125, 330].map((x) => {
      const data = ctx.getImageData(x * 2, 800, 1, 40).data;
      return Array.from(data).filter((v, i) => i % 4 === 0 && v < 125).length;
    });
  });
  console.log("Ink widths", pressures);
  assert.ok(pressures[1] > pressures[0] && pressures[0] > 0);
  const touch = (type, points) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map((x, id) => ({
        id,
        x: bounds.x + x,
        y: bounds.y + 250,
      })),
    });
  await touch("touchStart", [300, 400]);
  await touch("touchMove", [250, 450]);
  await touch("touchEnd", []);
  await p.waitForTimeout(100);
  console.log(await p.locator(".workFoot").innerText());
  await p.getByText("200%", { exact: true }).waitFor();
  await click("Reset view");
  const download = p.waitForEvent("download");
  await click("Save visible paper as PNG");
  assert.equal((await download).suggestedFilename(), "English-C-working.png");
  await click("Geometry tools");
  await p.screenshot({ path: "/tmp/geo.png", scale: "css" });
  await p.keyboard.press("Escape");
  await p.keyboard.press("Escape");
  await canvas.waitFor({ state: "hidden" });
  for (const t of ["Complex numbers", "Optimization"]) {
    await click(t);
    await p.locator(".verona h3").waitFor();
    assert.ok(p.url().includes(t.toLowerCase().replace(" ", "-")));
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await click("Show your work");
  await canvas.waitFor();
  await click("Geometry tools");
  await p.screenshot({ path: "/tmp/workmobile.png", scale: "css" });
  await click("Perpendicular bisector");
  assert.ok(
    await p
      .locator("dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await click("Close workspace");
  assert.deepEqual(errors, []);
  console.log(
    "Verified lazy workspace, construction, undo, erasing, persistence, pen pressure, pinch zoom, export and mobile layout",
  );
} finally {
  await b.close();
}

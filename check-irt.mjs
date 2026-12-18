import { archive } from "./config.js";
import assert from "node:assert/strict";
import fs from "node:fs";
import { draw, report } from "./irt.js";
const bank = new Map(
  fs
    .readFileSync(archive, "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const item = JSON.parse(line);
      return [item.id, item];
    }),
);
const state = (answers = []) => ({ history: [], active: { answers } });
const q = (band) => [...bank.values()].find((x) => x.score_band === band);
const one = (band, correct) =>
  report(state([{ id: q(band).id, correct }]), bank).theta;
assert.equal(report(state(), bank), null);
assert.ok(one(7, true) > one(1, true));
assert.ok(one(1, false) < one(7, false));
assert.ok(one(4, false) < 0 && one(4, true) > 0);
const initial = (level) =>
  bank.get(draw(state(), bank, level, () => 0.5)).score_band;
assert.ok(initial("S") < initial("S+") && initial("S+") < initial("H"));
assert.equal(initial("S+"), initial(null));
function simulate(correct) {
  const s = state();
  const seen = new Set(),
    skills = new Set();
  const bands = [];
  for (let i = 0; i < 80; i++) {
    const id = draw(s, bank, null, () => 0.5);
    assert.ok(!seen.has(id));
    seen.add(id);
    const q = bank.get(id);
    bands.push(q.score_band);
    skills.add(q.skill);
    s.active.answers.push({ id, correct });
    if (i === 19) {
      assert.deepEqual(report(s, bank, "H"), report(s, bank, "S"));
      s.history.unshift(s.active);
      s.active = { answers: [] };
    }
  }
  const result = report(s, bank);
  assert.equal(result.responses, 60);
  assert.ok(result.sd > 0 && result.sd < 1);
  assert.ok(Number.isFinite(result.theta));
  assert.ok(skills.size >= 5);
  assert.deepEqual(result, report(state(s.active.answers), bank));
  return { band: bands.at(-1), ...result };
}
const strong = simulate(true),
  weak = simulate(false);
assert.ok(strong.theta > weak.theta);
assert.equal(strong.band, 7);
assert.equal(weak.band, 1);
const tiny = new Map([
  [q(1).id, q(1)],
  [q(7).id, q(7)],
]);
const answered = state([{ id: q(1).id, correct: false }]);
assert.equal(draw(answered, tiny), q(7).id);
answered.active.answers.push({ id: q(7).id, correct: true });
assert.equal(draw(answered, tiny), null);
console.log(
  "Verified Rasch direction, prior fade, skill variety, recent window, extreme scores and exhaustion",
);

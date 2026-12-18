import assert from "node:assert/strict";
import { bankSize, problemAt } from "./math-bank.js";
import { eligible, activeBonus } from "./bonus.js";
import { recordResponse } from "./practice-review.js";
import katex from "katex";
const seen = new Set();
for (let i = 0; i < bankSize; i++) {
  const p = problemAt(i);
  assert.equal(new Set(p.options).size, 4);
  assert.ok(p.options[p.answer]);
  seen.add(p.formula);
  if (p.topic === "Geometry") {
    const [a, b, c] = p.sides;
    assert.ok(a + b > c && b + c > a && a + c > b);
  }
  for (const v of [
    p.formula,
    p.solution,
    ...(p.topic === "Geometry" ? [] : p.options),
  ])
    katex.renderToString(v, { throwOnError: true });
}
assert.equal(seen.size, 2100);
function run(correct, fast) {
  const s = { active: { answers: [] } };
  for (let i = 0; i < 20; i++) {
    assert.ok(!eligible(s.active.answers));
    s.issuedAt = 10000 * i;
    const answer = {
      id: String(i),
      time: s.issuedAt + (i < fast ? 2500 : 10000),
      correct: i < correct,
    };
    s.active.answers.push(answer);
    recordResponse(s, answer);
  }
  assert.equal(eligible(s.active.answers), correct >= 19);
  s.active.feedback = s.active.answers.at(-1);
  const t = s.active.feedback.time;
  if (correct >= 19) {
    assert.equal(activeBonus(s.active, [], t).waitMs, 45000);
    assert.equal(activeBonus(s.active, [], t + 44999).waitMs, 1);
    assert.equal(activeBonus(s.active, [], t + 45000).waitMs, 0);
    assert.equal(activeBonus(s.active, [s.active], t).script, null);
  } else assert.equal(activeBonus(s.active, [], t), null);
  return s.reviewFlag;
}
assert.equal(run(18, 20), undefined);
assert.equal(run(19, 14).rapid, false);
assert.equal(run(20, 15).rapid, true);
console.log(
  "Verified all 2,100 math variants, TeX, triangle dimensions and review thresholds",
);

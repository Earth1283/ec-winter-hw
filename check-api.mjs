import { archive } from "./config.js";
import { applyPractice } from "./src/practice.js";
import assert from "node:assert/strict";
import fs from "node:fs";
const url = process.env.EC_TEST_URL || "http://localhost:9004";
const bank = new Map(
  fs
    .readFileSync(archive, "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const q = JSON.parse(line);
      assert.equal(q.section, "reading_and_writing");
      return [q.id, q];
    }),
);
assert.equal(bank.size, 1845);
assert.equal((await fetch(url + "/data/english.jsonl")).status, 404);
const res = await fetch(url + "/api/state");
const cookie = res.headers.get("set-cookie").split(";")[0];
assert.ok(res.headers.get("content-encoding"));
let s = await res.json();
const full = async () =>
  (await fetch(url + "/api/state", { headers: { cookie } })).json();
const privateKeys =
  /"(level|difficulty|ability|section|theta|sd|score_band|irt|predicted)":/;

const seen = new Set(s.history.flatMap((h) => h.answers.map((a) => a.id)));
async function act(action, props) {
  const revision = s.revision;
  const r = await fetch(url + "/api/practice", {
    method: "POST",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ action, revision, ...props }),
  });
  assert.ok(r.ok);
  const response = await r.json();
  assert.doesNotMatch(JSON.stringify(response), privateKeys);
  if (response.delta) {
    assert.ok(!response.history && !response.skills);
    if (action === "answer") assert.ok(!response.delta.item);
  }
  s = applyPractice(s, response);
  return response;
}
for (const size of [20, 40, 60]) {
  await act("start", { size });
  for (let i = 0; i < size; i++) {
    const { id, key, explanation } = s.active.item;
    assert.equal(key, undefined);
    assert.equal(explanation, undefined);
    assert.ok(!seen.has(id));
    seen.add(id);
    if (!i) {
      const old = s.revision;
      const bookmark = await act("bookmark", { id });
      assert.equal(bookmark.delta.type, "bookmark");
      assert.equal(bookmark.delta.saved, true);
      await act("bookmark", { id, revision: old });
      assert.ok(s.saved.includes(id));
      assert.deepEqual(s, await full());
    }
    const previous = s.revision;
    const result = await act("answer", { choice: "B", id });
    assert.equal(result.delta.type, "feedback");
    if (!i) {
      assert.deepEqual(s, await full());
      await act("answer", { id, choice: "B", revision: previous });
      assert.deepEqual(s, await full());
    }
    assert.equal(s.active.item.key, bank.get(id).answer_key.correct_answers[0]);
    await act("answer", { choice: "A", id });
    assert.equal(s.active.answers.length, i + 1);
    await act("next", { id });
  }
  assert.deepEqual(s, await full());
  assert.equal(s.active, null);
  assert.equal(s.history[0].size, size);
}
console.log(
  "Verified 1,845 English records, unique practice, server scoring and student response fields",
);

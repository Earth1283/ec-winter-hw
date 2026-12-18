// Server only. The SAT archive supplies ordinal bands, not calibrated item parameters.
const bands = [1, 2, 3, 4, 5, 6, 7];
const windowSize = 60;
const target = 0.7;
const difficulty = (band) => (band - 4) * 0.7 - 1;
const probability = (theta, band) =>
  1 / (1 + Math.exp(difficulty(band) - theta));

// Equally spaced quadrature over a normal prior with unit standard deviation.
const grid = Array.from({ length: 141 }, (_, i) => {
  const theta = (i - 70) / 10;
  const p = bands.map((b) => probability(theta, b));
  return { theta, p, hit: p.map(Math.log), miss: p.map((x) => Math.log1p(-x)) };
});

function observations(practice, bank) {
  // Sessions are stored newest first, answers oldest first within each session.
  const used = new Set();
  const recent = [];
  for (const session of [practice.active, ...practice.history]) {
    if (!session) continue;
    for (let i = session.answers.length - 1; i >= 0; i--) {
      const { id, correct } = session.answers[i];
      if (used.has(id)) continue;
      used.add(id);
      const item = bank.get(id);
      if (item && recent.length < windowSize) recent.push({ item, correct });
    }
  }
  return { used, recent };
}

function estimate(recent, level) {
  const offset = level === "H" ? 1 : level === "S" ? -1 : 0;
  const prior = offset * Math.max(0, 1 - recent.length / 20);
  const hits = bands.map(() => 0),
    misses = bands.map(() => 0);
  for (const { item, correct } of recent) {
    const counts = correct ? hits : misses;
    counts[item.score_band - 1]++;
  }
  const logWeights = grid.map(({ theta, hit, miss }) => {
    let logP = -0.5 * (theta - prior) ** 2;
    for (let i = 0; i < bands.length; i++)
      logP += hits[i] * hit[i] + misses[i] * miss[i];
    return logP;
  });
  const max = Math.max(...logWeights);
  const weights = logWeights.map((w) => Math.exp(w - max));
  const sum = weights.reduce((a, b) => a + b, 0);
  const expected = (fn) =>
    grid.reduce((total, point, i) => total + weights[i] * fn(point), 0) / sum;
  const theta = expected((point) => point.theta);
  const sd = Math.sqrt(expected((point) => (point.theta - theta) ** 2));
  const predicted = bands.map((_, i) => expected((point) => point.p[i]));
  return { theta, sd, predicted };
}

export function report(practice, bank, level) {
  const { recent } = observations(practice, bank);
  if (!recent.length) return null;
  const { theta, sd } = estimate(recent, level);
  return { theta, sd, responses: recent.length };
}

// Randomize between the available bands bracketing the target so their
// weighted predicted success rate is the target, even with a sparse bank.
function chooseBand(available, predicted, random) {
  let easier;
  for (const band of available) {
    const p = predicted[band - 1];
    if (p <= target) {
      if (!easier) return band;
      const high = predicted[easier - 1];
      return random() < (target - p) / (high - p) ? easier : band;
    }
    easier = band;
  }
  return easier;
}

export function draw(practice, bank, level, random = Math.random) {
  const { recent, used } = observations(practice, bank);
  const buckets = bands.map(() => []);
  for (const item of bank.values()) {
    if (!used.has(item.id)) buckets[item.score_band - 1].push(item);
  }
  const available = bands.filter((b) => buckets[b - 1].length);
  if (!available.length) return null;
  const { predicted } = estimate(recent, level);
  const band = chooseBand(available, predicted, random);
  const pool = buckets[band - 1];
  // Among comparably difficult items, favor skills not seen recently.
  const skill = (item) => item.skill.toLowerCase();
  const counts = new Map();
  for (const { item } of recent.slice(0, 10)) {
    const key = skill(item);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const groups = Map.groupBy(pool, skill);
  const skills = [...groups.keys()];
  const least = Math.min(...skills.map((key) => counts.get(key) || 0));
  const candidates = skills.filter((key) => (counts.get(key) || 0) === least);
  const pick = (list) => list[Math.floor(random() * list.length)];
  return pick(groups.get(pick(candidates))).id;
}

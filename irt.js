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

const logWeights = new Float64Array(grid.length);
const weights = new Float64Array(grid.length);
const bankIndexCache = new WeakMap();

function indexBank(bank) {
  let indexed = bankIndexCache.get(bank);
  if (indexed && indexed.size === bank.size) return indexed;
  const byBandSkill = bands.map(() => ({
    items: [],
    skillMap: new Map(),
    skills: [],
  }));
  for (const item of bank.values()) {
    const skill = item.skillLower ?? item.skill.toLowerCase();
    const bucket = byBandSkill[item.score_band - 1];
    bucket.items.push({ id: item.id, skill });
    let list = bucket.skillMap.get(skill);
    if (!list) {
      list = [];
      bucket.skillMap.set(skill, list);
    }
    list.push(item.id);
  }
  for (const bucket of byBandSkill) {
    bucket.skills = [...bucket.skillMap.entries()];
    delete bucket.skillMap;
  }
  indexed = { size: bank.size, byBandSkill };
  bankIndexCache.set(bank, indexed);
  return indexed;
}

function observations(practice, bank, needUsed = true) {
  // Sessions are stored newest first, answers oldest first within each session.
  const used = new Set();
  const recent = [];
  for (const session of [practice.active, ...practice.history]) {
    if (!session) continue;
    for (let i = session.answers.length - 1; i >= 0; i--) {
      const { id, correct } = session.answers[i];
      if (used.has(id)) continue;
      used.add(id);
      if (recent.length < windowSize) {
        const item = bank.get(id);
        if (item) {
          recent.push({ item, correct });
          if (!needUsed && recent.length === windowSize) {
            return { used, recent };
          }
        }
      }
    }
  }
  return { used, recent };
}

function estimate(recent, level, wantSummary = true, wantPredicted = true) {
  const offset = level === "H" ? 1 : level === "S" ? -1 : 0;
  const prior = offset * Math.max(0, 1 - recent.length / 20);
  const hits = [0, 0, 0, 0, 0, 0, 0];
  const misses = [0, 0, 0, 0, 0, 0, 0];
  for (const { item, correct } of recent) {
    const counts = correct ? hits : misses;
    counts[item.score_band - 1]++;
  }
  let max = -Infinity;
  for (let g = 0; g < grid.length; g++) {
    const { theta, hit, miss } = grid[g];
    let logP = -0.5 * (theta - prior) ** 2;
    for (let i = 0; i < bands.length; i++)
      logP += hits[i] * hit[i] + misses[i] * miss[i];
    logWeights[g] = logP;
    if (logP > max) max = logP;
  }
  let sum = 0;
  for (let g = 0; g < grid.length; g++) {
    const w = Math.exp(logWeights[g] - max);
    weights[g] = w;
    sum += w;
  }
  let theta;
  let sd;
  if (wantSummary) {
    theta = 0;
    for (let g = 0; g < grid.length; g++) theta += weights[g] * grid[g].theta;
    theta /= sum;
    let variance = 0;
    for (let g = 0; g < grid.length; g++) {
      const d = grid[g].theta - theta;
      variance += weights[g] * d * d;
    }
    sd = Math.sqrt(variance / sum);
  }
  let predicted;
  if (wantPredicted) {
    predicted = [0, 0, 0, 0, 0, 0, 0];
    for (let g = 0; g < grid.length; g++) {
      const w = weights[g];
      const p = grid[g].p;
      for (let i = 0; i < bands.length; i++) predicted[i] += w * p[i];
    }
    for (let i = 0; i < bands.length; i++) predicted[i] /= sum;
  }
  return { theta, sd, predicted };
}

export function report(practice, bank, level) {
  const { recent } = observations(practice, bank, false);
  if (!recent.length) return null;
  const { theta, sd } = estimate(recent, level, true, false);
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
  const { recent, used } = observations(practice, bank, true);
  const { byBandSkill } = indexBank(bank);
  const available = [];
  for (const b of bands) {
    if (byBandSkill[b - 1].items.some((entry) => !used.has(entry.id)))
      available.push(b);
  }
  if (!available.length) return null;
  const { predicted } = estimate(recent, level, false, true);
  const band = chooseBand(available, predicted, random);
  // Among comparably difficult items, favor skills not seen recently.
  const counts = new Map();
  for (let i = 0; i < 10 && i < recent.length; i++) {
    const { item } = recent[i];
    const key = item.skillLower ?? item.skill.toLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  let least = Infinity;
  const candidates = [];
  for (const [skillKey, ids] of byBandSkill[band - 1].skills) {
    const c = counts.get(skillKey) || 0;
    if (c > least) continue;
    const unused = ids.filter((id) => !used.has(id));
    if (!unused.length) continue;
    if (c < least) {
      least = c;
      candidates.length = 0;
    }
    candidates.push(unused);
  }
  const pick = (list) => list[Math.floor(random() * list.length)];
  return pick(pick(candidates));
}

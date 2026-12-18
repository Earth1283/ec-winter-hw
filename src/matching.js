const normalize = (value) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}|[\s.-]/gu, "");
function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row.push(
        Math.min(
          prev[j] + 1,
          row[j - 1] + 1,
          prev[j - 1] + Number(a[i - 1] !== b[j - 1]),
        ),
      );
    prev = row;
  }
  return prev[b.length];
}
function score(q, label) {
  const text = normalize(label);
  if (!q || text === q) return 0;
  if (text.startsWith(q)) return 1;
  if (text.includes(q)) return 2;
  let i = 0;
  for (const ch of text) if (ch === q[i]) i++;
  if (i === q.length) return 3;
  if (q.length < 3 || q.length > 64) return Infinity;
  const d = distance(q, text.slice(0, q.length + 1));
  return d <= Math.max(1, Math.floor(q.length / 3)) ? 4 + d : Infinity;
}
export function matchesFor(items, query) {
  const q = normalize(query);
  return items
    .map((item) => ({
      item,
      rank: Math.min(...item.terms.map((t) => score(q, t))),
    }))
    .filter((r) => Number.isFinite(r.rank))
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        a.item.label.localeCompare(b.item.label, undefined, { numeric: true }),
    )
    .map((r) => r.item);
}
export function optionsFor(roster) {
  const keys = new Map();
  function add(type, label, r) {
    if (!label) return;
    const person = type === "Student name";
    const id = type + "/" + (person ? r.username : label);
    if (!keys.has(id))
      keys.set(id, {
        id,
        type,
        label,
        terms: person ? [label, r.username, ...label.split(/\s+/)] : [label],
        members: [],
      });
    keys.get(id).members.push(r);
  }
  for (const r of roster) {
    add("Class", r.section, r);
    if (r.room) add("Class", "Homeroom " + r.room, r);
    add("Level", r.level, r);
    add("Student name", r.name, r);
  }
  return Array.from(keys.values());
}

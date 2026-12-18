// Only first submissions reach this function. Keep timing out of the answer
// objects, since those are also returned to students in state and reviews.
export function recordResponse(practice, answer) {
  const elapsed = answer.time - practice.issuedAt;
  delete practice.issuedAt;
  const recent = (practice.recentPace ??= []);
  recent.push(Number.isFinite(elapsed) && elapsed >= 0 ? elapsed < 3000 : null);
  if (recent.length > 20) recent.shift();
  const answers = practice.active.answers;
  if (answers.length < 20) return;
  const correct = answers.slice(-20).filter((a) => a.correct).length;
  if (correct < 19) return;
  const fast = recent.filter(Boolean).length;
  const rapid = fast >= 15;
  const previous = practice.reviewFlag;
  // Don't keep resurfacing overlapping windows after a teacher reviews them.
  // A new rapid pattern can still upgrade an accuracy-only observation.
  if (
    previous &&
    ((previous.rapid && !previous.reviewed) ||
      (answers.length - (practice.lastFlagAt ?? -20) < 20 &&
        (!rapid || previous.rapid)))
  )
    return;
  practice.lastFlagAt = answers.length;
  practice.reviewFlag = {
    id: answer.id,
    time: answer.time,
    correct,
    rapid,
    fast,
    measured: recent.filter((x) => x !== null).length,
  };
}

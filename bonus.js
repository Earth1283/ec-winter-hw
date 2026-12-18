// Eligibility is independent of staff-only timing flags.
function firstWindow(answers) {
  let hits = 0;
  for (let i = 0; i < answers.length; i++) {
    hits += Number(answers[i].correct);
    if (i >= 20) hits -= Number(answers[i - 20].correct);
    if (i >= 19 && hits >= 19) return i;
  }
  return -1;
}
export function eligible(answers) {
  return answers.length >= 20 && firstWindow(answers) === answers.length - 1;
}

// Alternate by qualifying session, so refreshes and retries don't reroll a bonus.
export function examinerScript(history) {
  const count = history.filter(
    (session) => firstWindow(session.answers) >= 0,
  ).length;
  return count % 2 === 0 ? count / 2 : null;
}

// The answer timestamp is persisted with practice, including across restarts.
export function activeBonus(active, history, now = Date.now()) {
  if (!active?.feedback || !eligible(active.answers)) return null;
  return {
    script: examinerScript(history),
    waitMs: Math.max(0, active.feedback.time + 45_000 - now),
  };
}

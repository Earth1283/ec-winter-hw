// A full snapshot is used on page load and when a second device has changed
// the account. Normal actions only transfer the part the browser doesn't have.
export function applyPractice(state, response) {
  if (!response.delta) return response;
  const { revision, goal, delta } = response;
  const next = { ...state, revision, bonus: response.bonus };
  if (goal !== undefined) next.goal = goal;
  const a = state.active;
  switch (delta.type) {
    case "bookmark":
      next.saved = delta.saved
        ? [delta.id, ...state.saved.filter((id) => id !== delta.id)]
        : state.saved.filter((id) => id !== delta.id);
      break;
    case "item":
      next.active = {
        id: delta.item.id,
        item: delta.item,
        size: delta.size,
        answers: a?.answers || [],
      };
      break;
    case "feedback": {
      const { answer, key, explanation } = delta;
      next.active = {
        ...a,
        feedback: answer,
        answers: [...a.answers, answer],
        item: { ...a.item, ...answer, key, explanation },
      };
      next.skills = { ...state.skills, [answer.id]: a.item.skill };
      break;
    }
    case "done":
      next.active = null;
      next.history = [
        { time: delta.time, size: a.size, answers: a.answers },
        ...state.history,
      ];
      break;
    default:
      throw Error("Unknown practice update. Refresh to sync your session.");
  }
  return next;
}

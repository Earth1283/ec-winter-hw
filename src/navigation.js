import { useEffect, useState } from "react";

const paths = {
  Home: "",
  Progress: "progress",
  Saved: "saved",
  Practice: "practice",
  Review: "review",
  Summary: "session",
  Overview: "teacher",
  Students: "teacher/students",
  Questions: "teacher/questions",
  Goals: "teacher/goals",
  "Examiner preview": "teacher/role-reversal",
  "Bonus preview": "teacher/calculus",
  "Sign in": "login",
  Activate: "activate",
  Settings: "settings",
};
function read() {
  const path = location.hash.slice(1);
  const page = Object.keys(paths).find((key) => paths[key] === path);
  if (page) return [page];
  if (path.startsWith("teacher/calculus/"))
    return ["Bonus preview", path.split("/")[2]];
  const match = /^(practice|review|session)\/([a-zA-Z0-9_-]+)$/.exec(path);
  return match
    ? [Object.keys(paths).find((key) => paths[key] === match[1]), match[2]]
    : ["Home"];
}
export function useNavigation() {
  const [route, set] = useState(read);
  useEffect(() => {
    const restore = () => set(read());
    window.addEventListener("popstate", restore);
    window.addEventListener("hashchange", restore);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener("hashchange", restore);
    };
  }, []);
  function go(page, id, replace = false) {
    const path = paths[page] + (id ? "/" + id : "");
    const target = path ? "#" + path : "";
    if (location.hash === target) return;
    history[replace ? "replaceState" : "pushState"](
      { from: location.hash },
      "",
      location.pathname + location.search + target,
    );
    set(read());
    window.scrollTo(0, 0);
  }
  return [route, go];
}
export function useEntryState(key, initial) {
  const [value, set] = useState(() => history.state?.[key] ?? initial);
  return [
    value,
    (next) => {
      history.replaceState({ ...history.state, [key]: next }, "");
      set(next);
    },
  ];
}

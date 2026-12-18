import React, { useEffect, useState } from "react";
import { Timer } from "@phosphor-icons/react";

// Update the full question only at expiry. Only the label ticks each second.
export function useWaiting(until) {
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!until) return;
    let timer;
    function schedule() {
      const remaining = until - performance.now();
      if (remaining > 0) timer = setTimeout(schedule, Math.ceil(remaining));
      else refresh(until);
    }
    schedule();
    return () => clearTimeout(timer);
  }, [until]);
  return until > performance.now();
}

export function Countdown({ until }) {
  const seconds = () =>
    Math.max(0, Math.ceil((until - performance.now()) / 1000));
  const [remaining, set] = useState(seconds);
  useEffect(() => {
    let timer;
    function tick() {
      const n = seconds();
      set(n);
      if (n)
        timer = setTimeout(
          tick,
          Math.max(1, Math.ceil(until - performance.now() - (n - 1) * 1000)),
        );
    }
    tick();
    return () => clearTimeout(timer);
  }, [until]);
  return (
    <span className="bonusTimer" role="timer">
      <Timer size={18} aria-hidden="true" />
      Practice resumes in {remaining}s
    </span>
  );
}

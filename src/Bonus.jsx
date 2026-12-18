import { Countdown } from "./Countdown.jsx";
import React, { useState, useEffect, lazy, Suspense } from "react";
import {
  ArrowLeft,
  ArrowRight,
  MathOperations,
  X,
  ArrowsClockwise,
  NotePencil,
} from "@phosphor-icons/react";

const Workpad = lazy(() => import("./Workpad.jsx"));
const topics = [
  "Calculus",
  "Algebra",
  "Geometry",
  "Linear algebra",
  "Complex numbers",
  "Optimization",
];
function loadRenderer() {
  return Promise.all([
    import("katex"),
    import("katex/dist/katex.min.css"),
  ]).then(([module]) => module.default.renderToString);
}

export function Bonus({ topic, close, waiting, until }) {
  const [mounted, mount] = useState(false);
  const [working, work] = useState(false);
  const { saver, network } = document.documentElement.dataset;
  const [started, start] = useState(
    Boolean(topic) ||
      !(saver === "On" || (network === "slow" && saver !== "Off")),
  );
  const [resource, set] = useState(null);
  const [error, fail] = useState(false);
  const [pick, choose] = useState(null);
  useEffect(() => {
    if (!started) return;
    const controller = new AbortController();
    const url = topic
      ? "/api/bonus/preview?topic=" + encodeURIComponent(topic)
      : "/api/bonus";
    const question = fetch(url, { signal: controller.signal }).then((r) => {
      if (!r.ok) throw Error();
      return r.json();
    });
    Promise.all([question, loadRenderer()])
      .then(([q, render]) => {
        if (!controller.signal.aborted) set({ q, render });
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [started, topic]);
  const q = resource?.q;
  const math = (value, displayMode = false) => (
    <span
      className="equation"
      dangerouslySetInnerHTML={{
        __html: resource.render(value, {
          displayMode,
          throwOnError: false,
          trust: false,
          output: "htmlAndMathml",
        }),
      }}
    />
  );
  const problem = q && (
    <>
      {q.scene ? (
        <div className="verona">
          <small>Romeo and Juliet</small>
          <h3>{q.scene}</h3>
          <p>{q.context}</p>
        </div>
      ) : null}
      <div className="bonusPrompt">{q.prompt}</div>
      {q.topic === "Geometry" && <Triangles sides={q.sides} />}
      {math(q.formula, true)}
    </>
  );
  return (
    <aside className="calculus">
      <div className="between">
        <strong>
          <MathOperations size={21} />
          {q?.scene ? (
            q.topic
          ) : q?.topic === "Calculus" ? (
            <>
              English C<span>alculus</span>
            </>
          ) : (
            "Plot twist"
          )}
        </strong>
        {!waiting && (
          <button aria-label="Dismiss bonus" onClick={close}>
            <X size={20} />
          </button>
        )}
      </div>
      {!started ? (
        <>
          <p>You’ve unlocked a surprise subject change.</p>
          <button className="link" onClick={() => start(true)}>
            Load math bonus <ArrowRight />
          </button>
        </>
      ) : error ? (
        <p role="alert">
          The math department is offline. Carry on with English.
        </p>
      ) : !q ? (
        <p role="status">Changing subjects…</p>
      ) : (
        <>
          {!q.scene && (
            <p>
              {q.topic === "Calculus"
                ? "Apparently English was too easy. The C stands for calculus now."
                : q.topic === "Geometry"
                  ? "The English department has run out of words. Please accept these triangles."
                  : "We lost the letter x. Could you find it?"}
            </p>
          )}
          {problem}
          <button
            className="link openWork"
            onClick={() => {
              mount(true);
              work(true);
            }}
          >
            <NotePencil />
            Show your work
          </button>
          {mounted && (
            <Suspense fallback={<p role="status">Opening workspace…</p>}>
              <Workpad
                open={working}
                close={() => work(false)}
                problem={problem}
              />
            </Suspense>
          )}
          <div
            className={
              "bonusOptions " + (q.topic === "Geometry" ? "proofs" : "")
            }
          >
            {q.options.map((value, i) => (
              <button
                key={value}
                disabled={pick !== null}
                className={
                  pick === null
                    ? ""
                    : i === q.answer
                      ? "right"
                      : i === pick
                        ? "missed"
                        : ""
                }
                onClick={() => choose(i)}
              >
                <span>{"ABCD"[i]}</span>
                {q.topic === "Geometry" ? value : math(value)}
              </button>
            ))}
          </div>
          {pick !== null && (
            <div className="bonusResult" role="status">
              <b>
                {q.scene
                  ? pick === q.answer
                    ? "Correct."
                    : "The correct response is " + "ABCD"[q.answer] + "."
                  : pick === q.answer
                    ? "Correct. The math department wants you back."
                    : "The answer is " +
                      "ABCD"[q.answer] +
                      ". Your English grade is safe."}
              </b>
              <p>{q.reason}</p>
              {math(q.solution, true)}
            </div>
          )}
        </>
      )}
      <div className="between">
        <small>Optional, no points</small>
        {waiting ? (
          <Countdown until={until} />
        ) : (
          <button className="link" onClick={close}>
            Back to English <ArrowRight />
          </button>
        )}
      </div>
    </aside>
  );
}
function Triangles({ sides: [ab, bc, ac] }) {
  const x = (ab ** 2 + bc ** 2 - ac ** 2) / (2 * bc);
  const y = Math.sqrt(ab ** 2 - x ** 2);
  const scale = Math.min(124 / bc, 80 / y);
  const width = bc * scale;
  const top = x * scale;
  const height = y * scale;
  return (
    <svg
      className="triangles"
      viewBox="0 0 320 126"
      role="img"
      aria-label="Triangles ABC and DEF, schematic, not drawn to scale"
    >
      {[
        ["A", "B", "C"],
        ["D", "E", "F"],
      ].map(([a, b, c], i) => (
        <g
          key={a}
          transform={`translate(${(i ? 236 : 78) - (width * (i ? 1 : 0.8)) / 2},102) scale(${i ? 1 : 0.8})`}
        >
          <path
            d={`M ${top} ${-height} L 0 0 L ${width} 0 Z`}
            stroke="currentColor"
            strokeWidth="2"
            fill="currentColor"
            fillOpacity=".06"
            strokeLinejoin="round"
          />
          <g
            fontSize="14"
            fill="currentColor"
            fontStyle="italic"
            textAnchor="middle"
          >
            <text x={top} y={-height - 6}>
              {a}
            </text>
            <text x="-6" y="16">
              {b}
            </text>
            <text x={width + 6} y="16">
              {c}
            </text>
          </g>
        </g>
      ))}
    </svg>
  );
}
export function BonusPreview({ go, slug }) {
  const topic =
    topics.find((t) => t.toLowerCase().replace(" ", "-") === slug) ||
    "Calculus";
  function select(t) {
    go(
      "Bonus preview",
      t === "Calculus" ? undefined : t.toLowerCase().replace(" ", "-"),
    );
  }
  const [version, reroll] = useState(0);
  return (
    <div className="bonusPreview">
      <button className="link" onClick={() => go("Questions")}>
        <ArrowLeft />
        Questions
      </button>
      <h1>Math surprise</h1>
      <p>
        Teacher preview. Try the optional question students see after a strong
        run.
      </p>
      <div className="chips">
        {topics.map((t) => (
          <button key={t} aria-pressed={topic === t} onClick={() => select(t)}>
            {t}
          </button>
        ))}
      </div>
      <Bonus
        key={topic + version}
        topic={topic}
        close={() => go("Questions")}
      />
      <button className="link" onClick={() => reroll(version + 1)}>
        <ArrowsClockwise />
        Another question
      </button>
    </div>
  );
}

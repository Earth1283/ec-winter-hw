import { verona } from "./verona.js";
import { createHash } from "node:crypto";
const tex = String.raw;
const power = (v, n) => (n === 1 ? v : v + "^{" + n + "}");
const fraction = (a, b) => tex`\frac{${a}}{${b}}`;
const pair = (r, s) => tex`x\in\{${Math.min(r, s)},\,${Math.max(r, s)}\}`;
const types = {
  ...verona,
  Calculus: [
    (a, b) => {
      const n = (b % 6) + 2;
      const u = "(" + a + "x+" + b + ")";
      return [
        "Find the derivative.",
        "f(x)=" + power(u, n),
        [
          n * a + power(u, n - 1),
          n + power(u, n - 1),
          a + power(u, n),
          n * a + power(u, n),
        ],
        "The power rule brings the exponent down. The chain rule also multiplies by the slope of the inner expression.",
        tex`f'(x)=${n * a}${power(u, n - 1)}`,
      ];
    },
    (a, b) => {
      const u = a + "x+" + b;
      return [
        "Find the derivative.",
        tex`f(x)=\ln(${u})`,
        [fraction(a, u), fraction(1, u), fraction(u, a), fraction(-a, u)],
        "Divide the derivative of the inner expression by the expression itself.",
        tex`f'(x)=${fraction(a, u)}`,
      ];
    },
    (a, b) => {
      const u = "(" + a + "x+" + b + ")";
      return [
        "Find the derivative.",
        tex`f(x)=\sin${u}`,
        [
          tex`${a}\cos${u}`,
          tex`\cos${u}`,
          tex`-${a}\cos${u}`,
          tex`${a}\sin${u}`,
        ],
        "Differentiate sine, then multiply by the inner derivative.",
        tex`f'(x)=${a}\cos${u}`,
      ];
    },
    (a, b) => {
      const value = a * b * b + b;
      return [
        "Evaluate the definite integral.",
        tex`\int_0^{${b}}(${2 * a}x+1)\,dx`,
        [value, value - b, value + b, 2 * value],
        "Evaluate the antiderivative at both limits and subtract.",
        tex`\left[${a}x^2+x\right]_0^{${b}}=${value}`,
      ];
    },
    (a, b) => [
      "Evaluate the limit.",
      tex`\lim_{x\to ${b}}\frac{${a}x^2-${a * b * b}}{x-${b}}`,
      [2 * a * b, a * b, a * b * 3, -2 * a * b],
      "Factor the numerator as a difference of squares. Cancel the common factor before substituting.",
      tex`\lim_{x\to ${b}}${a}(x+${b})=${2 * a * b}`,
    ],
  ],
  Algebra: [
    (a, b) => {
      const r = a,
        s = a + b;
      return [
        "Solve for both values of x.",
        tex`x^2-${r + s}x+${r * s}=0`,
        [pair(r, s), pair(-r, -s), pair(-r, s), pair(r, -s)],
        "Factor the quadratic and set each factor equal to zero.",
        tex`(x-${r})(x-${s})=0`,
      ];
    },
    (a, b) => {
      const r = a,
        s = a + b;
      return [
        "Solve for both values of x.",
        tex`x^2+${b === 1 ? "" : b}x-${r * s}=0`,
        [pair(r, -s), pair(-r, s), pair(r, s), pair(-r, -s)],
        "Look for two numbers whose sum is the linear coefficient and whose product is the constant.",
        tex`(x-${r})(x+${s})=0`,
      ];
    },
    (a, b) => [
      "Solve for x.",
      tex`${a}(x-${b})=${a * (a + b)}`,
      [a + 2 * b, a + b, a, -a - 2 * b].map((n) => "x=" + n),
      "Divide both sides by the outside coefficient, then add the constant inside the parentheses.",
      tex`x-${b}=${a + b}`,
    ],
    (a, b) => [
      "Solve the system for x.",
      tex`\begin{cases}x+y=${2 * a + b}\\ x-y=${b}\end{cases}`,
      [a + b, a, 2 * a + b, -b].map((n) => "x=" + n),
      "Add the equations to eliminate y, then divide by two.",
      tex`2x=${2 * (a + b)}`,
    ],
  ],
  Geometry: [
    (a, b) => {
      const left = 34 + a,
        right = 48 + b,
        top = 180 - left - right;
      return [
        "Which argument proves the triangles similar?",
        tex`\begin{gathered}\angle A=\angle D=${left}^\circ\\ \angle B=${right}^\circ,\quad \angle F=${top}^\circ\end{gathered}`,
        [
          "The angle sum gives ∠E = ∠B. Two matching angles prove similarity by AA.",
          "One matching angle alone proves similarity.",
          "Equal angles imply that all six sides have equal length.",
          "The triangles are similar by SSS because all angles add to 180°.",
        ],
        "The third angle in each triangle is determined by the other two. Two corresponding angles agree.",
        tex`\angle E=180^\circ-${left}^\circ-${top}^\circ=${right}^\circ`,
        [top, left, right].map((angle) => Math.sin((angle * Math.PI) / 180)),
      ];
    },
    (a, b) => {
      const k = b + 1;
      return [
        "Which argument proves the triangles similar?",
        tex`\begin{gathered}AB=${a},\ AC=${a + 2},\ \angle A=60^\circ\\DE=${a * k},\ DF=${(a + 2) * k},\ \angle D=60^\circ\end{gathered}`,
        [
          "The two pairs of sides are proportional and the included angles match. Apply SAS.",
          "The two known angles alone prove AA.",
          "The corresponding sides are equal, so the triangles are congruent.",
          "The side lengths must differ by the same amount to prove similarity.",
        ],
        "Compare the two sides around each equal angle. Both scale by the same factor.",
        tex`\frac{DE}{AB}=\frac{DF}{AC}=${k}`,
        [a, Math.sqrt(a * a + (a + 2) ** 2 - a * (a + 2)), a + 2],
      ];
    },
    (a, b) => {
      const k = b + 1;
      return [
        "Which argument proves the triangles similar?",
        tex`\begin{gathered}AB=${a + 1},\ BC=${a + 2},\ AC=${a + 3}\\DE=${(a + 1) * k},\ EF=${(a + 2) * k},\ DF=${(a + 3) * k}\end{gathered}`,
        [
          "All three corresponding side ratios match. Apply SSS.",
          "Both triangles have three different side lengths, so they are similar.",
          "The longer triangle has a larger perimeter, which proves similarity.",
          "The triangles are congruent because the corresponding sides are proportional.",
        ],
        "Match the sides from shortest to longest and compare the ratios.",
        tex`\frac{DE}{AB}=\frac{EF}{BC}=\frac{DF}{AC}=${k}`,
        [a + 1, a + 2, a + 3],
      ];
    },
  ],
};
function unpack([prompt, formula, choices, reason, solution, sides]) {
  return { prompt, formula, choices, reason, solution, sides };
}
export const topics = Object.keys(types);
export const bankSize = topics.reduce((n, t) => n + types[t].length * 100, 0);
export function problemAt(index, filter) {
  const families = filter ? [filter] : topics;
  let offset = index;
  for (const topic of families) {
    const size = types[topic].length * 100;
    if (offset >= size) {
      offset -= size;
      continue;
    }
    const a = Math.floor((offset % 100) / 10) + 2,
      b = (offset % 10) + 1;
    const result = types[topic][Math.floor(offset / 100)](a, b);
    const {
      prompt,
      formula,
      choices,
      reason,
      solution,
      sides,
      scene,
      context,
    } = Array.isArray(result) ? unpack(result) : result;
    const options = choices.map(String);
    const key = options[0];
    const seed = createHash("sha256").update(formula).digest();
    for (let i = options.length - 1; i > 0; i--) {
      const j = seed[i] % (i + 1);
      [options[i], options[j]] = [options[j], options[i]];
    }
    return {
      topic,
      scene,
      context,
      prompt,
      formula,
      options,
      answer: options.indexOf(key),
      reason,
      solution,
      sides,
    };
  }
  throw Error("Unknown bonus question");
}
export function pickProblem(seed, filter) {
  const count = filter ? types[filter].length * 100 : bankSize;
  return problemAt(
    createHash("sha256").update(seed).digest().readUInt32BE() % count,
    filter,
  );
}

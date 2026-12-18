// Each template is a fictional model of a scene in Romeo and Juliet.
// The first candidate is the key. The bank shuffles the choices on delivery.
const tex = String.raw;
const vector = (x, y) => tex`\begin{pmatrix}${x}\\${y}\end{pmatrix}`;
const complex = (x, y) =>
  x + (y < 0 ? "-" : "+") + (Math.abs(y) === 1 ? "" : Math.abs(y)) + "i";
const roots = (x, y) => x + tex`\pm ${y === 1 ? "" : y}i`;

export const verona = {
  "Linear algebra": [
    (a, b) => ({
      scene: "The ancient grudge",
      context:
        "A historian models the hostility of the Montagues and Capulets as a two-component column vector. Each public insult transforms the vector by the matrix below.",
      prompt:
        "If both houses begin equally hostile, by what factor does their hostility grow after one insult?",
      formula: tex`A=\begin{pmatrix}${a + b}&${b}\\${b}&${a + b}\end{pmatrix}`,
      choices: [a + 2 * b, a, a + b, 2 * (a + b)],
      reason:
        "Equal hostility points along the vector (1, 1). Each row acts on that vector by adding its entries.",
      solution: tex`A${vector(1, 1)}=${a + 2 * b}${vector(1, 1)}`,
    }),
    (a, b) => ({
      scene: "The Capulet ball",
      context:
        "At the masked ball, Romeo and Juliet take the same dance step. The choreographer enters Romeo’s displacement as a column vector and uses a reflection to obtain Juliet’s step.",
      prompt: "Which column vector gives Juliet’s displacement?",
      formula: tex`J=\begin{pmatrix}0&-1\\-1&0\end{pmatrix}${vector(a, a + b)}`,
      choices: [
        vector(-a - b, -a),
        vector(a + b, a),
        vector(-a, -a - b),
        vector(a, a + b),
      ],
      reason:
        "The reflection exchanges the two components and reverses both signs.",
      solution: tex`J=${vector(-a - b, -a)}`,
    }),
    (a, b) => ({
      scene: "The Capulet orchard",
      context:
        "For the balcony scene, the stage designer maps a scale drawing of the Capulet orchard onto the stage using the linear transformation below.",
      prompt: "By what factor does the area of the orchard change?",
      formula: tex`T=\begin{pmatrix}${a}&1\\-1&${b}\end{pmatrix}`,
      choices: [a * b + 1, a * b - 1, a * b, 2 * (a * b + 1)],
      reason:
        "The absolute value of the determinant gives the area scale factor. The off-diagonal product is negative.",
      solution: tex`|\det T|=|${a}\cdot${b}-(-1)|=${a * b + 1}`,
    }),
  ],
  "Complex numbers": [
    (a, b) => ({
      scene: "The masque",
      context:
        "The musicians change the measure. Romeo turns his direction of travel through a quarter turn counterclockwise. His original displacement is represented in the complex plane below.",
      prompt: "Which complex number represents the rotated displacement?",
      formula: "z=" + complex(a, a + b),
      choices: [
        complex(-a - b, a),
        complex(a + b, -a),
        complex(-a, -a - b),
        complex(a, -a - b),
      ],
      reason:
        "A counterclockwise quarter turn multiplies the displacement by i. The square of i is −1.",
      solution: tex`iz=i(${complex(a, a + b)})=${complex(-a - b, a)}`,
    }),
    (a, b) => ({
      scene: "The balcony",
      context:
        "In a vertical cross-section of the orchard, the real axis measures horizontal distance and the imaginary axis measures height, both in metres. Romeo stands at R. Juliet stands at J.",
      prompt: "What is the straight-line distance between them, in metres?",
      formula: tex`R=${a},\quad J=${complex(2 * a + b, b)}`,
      choices: [
        a * a + 2 * a * b + 2 * b * b,
        (a + b) ** 2,
        a * a + b * b,
        (a + 2 * b) ** 2,
      ].map((n) => tex`\sqrt{${n}}`),
      reason:
        "Subtract Romeo’s position from Juliet’s before taking the modulus. The horizontal distance is the difference of their real coordinates.",
      solution: tex`|J-R|=\sqrt{${a + b}^2+${b}^2}`,
    }),
    (a, b) => ({
      scene: "A pair of star-crossed lovers",
      context:
        "A lighting designer places two stars above the stage during the prologue. Their coordinates in the complex plane are the two roots of the equation below.",
      prompt: "Which pair gives the positions of both stars?",
      formula: tex`(z-${a})^2=-${b * b}`,
      choices: [roots(a, b), roots(-a, b), roots(a, b + 1), roots(-a, b + 1)],
      reason:
        "Take both imaginary square roots, then translate both points to the right by the same real amount.",
      solution: tex`z=${roots(a, b)}`,
    }),
  ],
  Optimization: [
    (a, b) => ({
      scene: "The undelivered letter",
      context:
        "Friar Laurence is revising his courier plan. The model below gives the delay in minutes when the messenger leaves x minutes after sunrise. The letter must reach Romeo in Mantua.",
      prompt:
        "How many minutes after sunrise should the messenger leave to minimize the delay?",
      formula: tex`D(x)=x^2-${2 * a}x+${a * a + b},\quad x\ge 0`,
      choices: [a, 2 * a, a + 1, a - 1],
      reason:
        "Complete the square. The squared term is smallest when it is zero, and the departure time is feasible.",
      solution: tex`D(x)=(x-${a})^2+${b}`,
    }),
    (a, b) => ({
      scene: "A rose by any other name",
      context:
        "In a production of the balcony scene, Romeo tosses a rose toward Juliet. Its height in metres after t seconds follows the model below.",
      prompt: "What is the maximum height of the rose in metres?",
      formula: tex`h(t)=-5t^2+${2 * a}t+${b},\quad t\ge 0`,
      choices: [a * a + 5 * b, a * a, 2 * a * a + 5 * b, a * a + 5 * b + 1].map(
        (n) => (n % 5 === 0 ? String(n / 5) : tex`\frac{${n}}{5}`),
      ),
      reason:
        "Set the vertical velocity to zero and substitute that time into the height equation. The parabola opens downward.",
      solution: tex`h\left(\frac{${a}}5\right)=\frac{${a * a + 5 * b}}5`,
    }),
    (a, b) => ({
      scene: "Friar Laurence’s herb garden",
      context:
        "The friar sets aside a rectangular herb plot against the abbey wall. Each of the two side fences costs " +
        a +
        " coins per metre. The front fence costs one coin per metre. The wall needs no fence.",
      prompt:
        "He spends all " +
        4 * a * b +
        " coins. What side length x, in metres, maximizes the area if y is the front length?",
      formula: tex`${2 * a}x+y=${4 * a * b},\quad x,y\ge0`,
      choices: [b, 2 * b, 4 * b, 3 * b],
      reason:
        "Substitute the remaining fence budget for y in the area formula. The maximum lies halfway between the two values of x that give zero area.",
      solution: tex`A=x(${4 * a * b}-${2 * a}x),\quad x=${b}`,
    }),
  ],
};

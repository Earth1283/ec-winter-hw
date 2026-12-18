import { Countdown } from "./Countdown.jsx";
import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  TextAa,
  PencilSimple,
} from "@phosphor-icons/react";
import "./examiner.css";

const scripts = [
  {
    id: "0417",
    play: "Macbeth",
    prompt: "How does Shakespeare make the witches’ predictions misleading?",
    response: [
      "macbeth got told he was safe till a wood came to his castle. and he looked at the wood and it was still there. so he went inside.",
      "but the army cutted off the branches and carryd them. a tree can come to your house if a man brings it. we had one in december.",
      "this is called equivocation. the witches told him what would happen and he put the word never in all by his self.",
      "i think that is the meanest way anybody ever told the truth.",
    ],
    marks: [3, 2, 3, 1],
    notes: [
      "The final sentence gives a clear interpretation of the witches’ deception.",
      "The account of the branches is accurate. Quoting the prophecy would make the language easier to examine.",
      "The observation about who supplied the word “never” explains exactly how Macbeth deceives himself.",
      "Sentence endings are generally clear. Capital letters and irregular verbs need attention.",
    ],
  },
  {
    id: "0632",
    play: "Hamlet",
    prompt: "Why does Hamlet arrange for the players to perform a murder?",
    response: [
      "hamlets dad is ded and also he came back to tell on his brother. i would of belived him becos he is my dad. but hamlet says it mite be the devil.",
      "so he puts on a littler play inside the play and makes his uncle wach the part with the poison in the ear. then the king gets up and wants lights.",
      "we was watching a man watching a man watching a play. this is metatheatre.",
      "i forgot the question. can i have my eraser back now.",
    ],
    marks: [2, 3, 2, 1],
    notes: [
      "The answer identifies Hamlet’s doubt but leaves the purpose of the test implicit.",
      "The ghost, the poisoning and the call for lights are relevant details from the play.",
      "The account of spectatorship is perceptive. Explain what the king’s reaction tells Hamlet.",
      "The sequence is readable despite errors in spelling and agreement.",
    ],
  },
  {
    id: "0186",
    play: "Romeo and Juliet",
    prompt:
      "What does Juliet question when she asks “Wherefore art thou Romeo?”",
    response: [
      "she knows were he is. well actualy she dont know hes in the bush yet. but she isnt asking were.",
      "wherefore means WHY. why did he have to be a montague. she says if a rose was called sumthing else it would smell the same. i called my sock a rose and it didnt work.",
      "the sock experiment supports juliets distinction between a signifier and the thing it signifies.",
      "mum made me put the experiment in the wash.",
    ],
    marks: [3, 2, 2, 1],
    notes: [
      "The writer distinguishes the meaning of “wherefore” from a question about location.",
      "The rose analogy supports the reading. A reference to Juliet’s request that Romeo give up his name would develop it.",
      "The comparison shows how a name differs from an object. Explain why the family name still matters to the lovers.",
      "Missing apostrophes, inconsistent capitals and spelling errors recur.",
    ],
  },
  {
    id: "0921",
    play: "King Lear",
    prompt: "How does the opening scene establish Lear’s failure of judgment?",
    response: [
      "the king is giving out england and he has got 3 daughters so what you do is get a ruler.",
      "he dident. he had a talking contest for who loved him the most. the 2 big ones said lots and cordelia said “Nothing, my lord.” so she got no england.",
      "he has confused the performance of filial devotion with filial devotion itself. my sister done the same when she said she loved grandad all the way to jupiter and got the big half of the cake.",
      "i love him to saturn now.",
    ],
    marks: [3, 3, 2, 1],
    notes: [
      "The writer identifies Lear’s mistake in judging love by the way it is expressed.",
      "Cordelia’s reply and the contrast with her sisters directly support the argument.",
      "The cake analogy explains the incentive to exaggerate. The answer could explore why Cordelia refuses to compete.",
      "The argument is easy to follow, but spelling, grammar and capitalization are inconsistent.",
    ],
  },
];
const rubric = [
  ["Interpretation", "Does the response answer the question?"],
  ["Textual evidence", "Are details from the play accurate and relevant?"],
  [
    "Analysis",
    "Does the writer explain how the evidence supports the reading?",
  ],
  ["Language", "Are grammar, spelling and punctuation controlled?"],
];
const scale = ["Absent", "Limited", "Sound", "Strong"];
const sum = (values) => values.reduce((a, b) => a + b, 0);
function MarkSheet({ script }) {
  const [marks, set] = useState(rubric.map(() => null));
  const [submitted, submit] = useState(false);
  const result = useRef(null);
  useEffect(() => {
    if (submitted) result.current?.focus();
  }, [submitted]);
  return (
    <section className="markSheet">
      <div className="between">
        <h2>{submitted ? "Moderation report" : "Marking guide"}</h2>
        <b>{sum(marks)} / 12</b>
      </div>
      {!submitted ? (
        <>
          <p>Assign one mark per criterion.</p>
          <div className="scoreKey">
            {scale.map((label, i) => (
              <span key={label}>
                <b>{i}</b> {label}
              </span>
            ))}
          </div>
          {rubric.map(([title, hint], i) => (
            <fieldset key={title}>
              <legend>{title}</legend>
              <p>{hint}</p>
              <div className="scores">
                {scale.map((label, n) => (
                  <label key={label}>
                    <input
                      type="radio"
                      name={title}
                      aria-label={n + " " + label}
                      checked={marks[i] === n}
                      onChange={() =>
                        set(marks.map((v, j) => (i === j ? n : v)))
                      }
                    />
                    <span>{n}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <button
            className="primary"
            disabled={marks.includes(null)}
            onClick={() => submit(true)}
          >
            Submit marks <ArrowRight />
          </button>
          <small>Practice exercise. Your marks stay on this screen.</small>
        </>
      ) : (
        <>
          <div className="moderation" tabIndex={-1} ref={result}>
            <p>
              Your mark is {sum(marks)} out of 12. The second examiner awarded{" "}
              {sum(script.marks)} out of 12.
            </p>
            {rubric.map(([title], i) => (
              <div key={title} className="criterion">
                <b>{title}</b>
                <div className="comparison">
                  You {marks[i]}/3 <span>Examiner {script.marks[i]}/3</span>
                  {marks[i] === script.marks[i] && (
                    <Check aria-label="Agreement" />
                  )}
                </div>
                <p>{script.notes[i]}</p>
              </div>
            ))}
          </div>
          <button className="link" onClick={() => submit(false)}>
            Revise marks
          </button>
        </>
      )}
    </section>
  );
}
export default function Examiner({
  index = 0,
  preview = false,
  close,
  waiting,
  until,
  saveExit,
}) {
  const [number, change] = useState(index);
  const [typed, toggle] = useState(false);
  const script = scripts[number % scripts.length];
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [number]);
  return (
    <div className="examiner">
      <div className="between examNav">
        {waiting ? (
          <Countdown until={until} />
        ) : (
          <button className="link" onClick={close}>
            <ArrowLeft />
            {preview ? "Questions" : "Return to practice"}
          </button>
        )}
        {waiting && (
          <button className="link" onClick={saveExit}>
            Save &amp; exit
          </button>
        )}
        {preview && (
          <button className="link" onClick={() => change(number + 1)}>
            Next script <ArrowRight />
          </button>
        )}
      </div>
      <div className="examTitle">
        <div>
          <h1>Examiner assignment</h1>
          <p>English C / Shakespeare / Written response</p>
        </div>
        <div className="scriptId">Candidate {script.id}</div>
      </div>
      <div className="desk">
        <article className="script">
          <div className="task">
            <div className="between">
              <h2>{script.play}</h2>
              <button
                className="link"
                aria-pressed={typed}
                onClick={() => toggle(!typed)}
              >
                {typed ? (
                  <>
                    <PencilSimple />
                    Handwriting
                  </>
                ) : (
                  <>
                    <TextAa />
                    Typed copy
                  </>
                )}
              </button>
            </div>
            <p>{script.prompt}</p>
          </div>
          <div className={typed ? "manuscript typed" : "manuscript"}>
            {script.response.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
          <div className="between paperFoot">
            <span>End of response</span>
            <span>Page 1 of 1</span>
          </div>
        </article>
        <MarkSheet key={script.id} script={script} />
      </div>
      {!preview &&
        (waiting ? (
          <Countdown until={until} />
        ) : (
          <button className="link examExit" onClick={close}>
            Return to practice <ArrowRight />
          </button>
        ))}
    </div>
  );
}

import { Check, ShieldCheck, X } from "@phosphor-icons/react/dist/ssr";

/**
 * What the assistant will and won't do, in plain words, on the page itself, so a parent or teacher looking over a
 * student's shoulder can trust it. Every line here is enforced in code, not only asked of the model.
 */
const WILL = [
  "Read your questions and show which lesson each one belongs to",
  "Give a hint, guide you one step at a time, or teach the idea on a similar example",
  "Check your working and point to the first line that goes wrong",
  "Give you practice questions like it, marked like any other practice",
];

const WONT = [
  "Give you the final answer to your own question",
  "Write your working for you",
  "Keep your photos: each one is read once, then thrown away",
  "Count your homework towards your marks: only practice questions do",
];

export function PromisePanel() {
  return (
    <aside className="hw-promise" aria-labelledby="hw-promise-title">
      <div className="hw-promise__head">
        <span className="hw-promise__seal" aria-hidden>
          <ShieldCheck size={22} weight="duotone" />
        </span>
        <h2 id="hw-promise-title">Help, not answers</h2>
      </div>
      <h3 className="hw-promise__label">Mindspark will</h3>
      <ul className="hw-promise__list">
        {WILL.map((line) => (
          <li key={line}>
            <Check size={16} weight="bold" aria-hidden className="is-will" />
            {line}
          </li>
        ))}
      </ul>
      <h3 className="hw-promise__label">Mindspark won&apos;t</h3>
      <ul className="hw-promise__list">
        {WONT.map((line) => (
          <li key={line}>
            <X size={16} weight="bold" aria-hidden className="is-wont" />
            {line}
          </li>
        ))}
      </ul>
      <p className="hw-promise__foot">
        <strong>For parents and teachers:</strong> before any reply is shown, it is checked against the answer, worked out separately. A reply that gives the
        answer away is never displayed.
      </p>
    </aside>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Warning } from "@phosphor-icons/react";
import { setTest } from "@/features/classes/server/teacher-actions";
import { closeChoices, fromLagosField, MAX_MINUTES, MIN_MINUTES, scheduleProblem, toLagosField, whenWords } from "@/lib/domain/classes/schedule";
import { useAction } from "./use-action";

interface Props {
  testId: string;
  suggested: number;
  /** The server's clock when the page was drawn. */
  now: number;
  students: number;
}

const LIMITS_OFFERED = [10, 15, 20, 30, 40, 60];

/** When a test runs. All times are Nigerian, whatever the laptop's own clock is set to. */
export function WhenPanel({ testId, suggested, now: drawnAt, students }: Props) {
  // Kept moving: a teacher may spend twenty minutes on the questions before setting the test.
  const [now, setNow] = useState(drawnAt);
  useEffect(() => {
    const ahead = drawnAt - Date.now();
    const timer = window.setInterval(() => setNow(Date.now() + ahead), 30_000);
    return () => window.clearInterval(timer);
  }, [drawnAt]);
  const [minutes, setMinutes] = useState(String(suggested));
  const [later, setLater] = useState(false);
  const [opens, setOpens] = useState(() => toLagosField(now + 24 * 60 * 60_000).slice(0, 11) + "08:00");
  const [closes, setCloses] = useState<string | null>(null);
  const { pending, error, run } = useAction();

  const length = Number(minutes);
  const opensAt = later ? fromLagosField(opens) : now;
  const choices = Number.isFinite(opensAt) ? closeChoices(opensAt, length) : [];
  const closeField = closes ?? (choices[0] ? toLagosField(choices[0].at) : "");
  const closesAt = fromLagosField(closeField);
  const problem = scheduleProblem({ minutes: length, opensAt, closesAt }, now);

  return (
    <form
      className="tch-when"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => setTest(testId, { minutes: length, opensAt: later ? opens : null, closesAt: closeField }));
      }}
    >
      <h2>Set this test</h2>

      <fieldset className="tch-form__set">
        <legend className="field__label">Time limit</legend>
        <div className="tch-picks">
          {[...new Set([...LIMITS_OFFERED, suggested])].sort((a, b) => a - b).map((n) => (
            <label key={n} className="tch-pick">
              <input type="radio" name="minutes-choice" checked={length === n} onChange={() => setMinutes(String(n))} />
              <span className="num">{n}</span>
            </label>
          ))}
          <span className="tch-side__or" aria-hidden>
            or
          </span>
          <input className="input tch-side__count" type="number" min={MIN_MINUTES} max={MAX_MINUTES} value={minutes} onChange={(e) => setMinutes(e.target.value)} aria-label="Time limit in minutes" />
        </div>
        <p className="field__hint">Minutes for each student, from the moment they start.</p>
      </fieldset>

      <fieldset className="tch-form__set">
        <legend className="field__label">Opens</legend>
        <div className="tch-picks">
          <label className="tch-pick">
            <input type="radio" name="opens-choice" checked={!later} onChange={() => { setLater(false); setCloses(null); }} />
            <span>Now</span>
          </label>
          <label className="tch-pick">
            <input type="radio" name="opens-choice" checked={later} onChange={() => { setLater(true); setCloses(null); }} />
            <span>At a set time</span>
          </label>
        </div>
        {later && <input className="input" type="datetime-local" value={opens} min={toLagosField(now)} onChange={(e) => { setOpens(e.target.value); setCloses(null); }} aria-label="Opening date and time" />}
      </fieldset>

      <fieldset className="tch-form__set">
        <legend className="field__label">Closes</legend>
        <div className="tch-picks tch-picks--stack">
          {choices.map((c) => (
            <label key={c.label} className="tch-pick">
              <input type="radio" name="closes-choice" checked={closeField === toLagosField(c.at)} onChange={() => setCloses(toLagosField(c.at))} />
              <span>
                {c.label} <small>{whenWords(new Date(c.at).toISOString(), now)}</small>
              </span>
            </label>
          ))}
        </div>
        <input className="input" type="datetime-local" value={closeField} onChange={(e) => setCloses(e.target.value)} aria-label="Closing date and time" />
        <p className="field__hint">Marks and answers appear for everyone once it closes, not before.</p>
      </fieldset>

      {(error ?? problem) && (
        <p className="banner banner--error" role="alert">
          <Warning size={18} aria-hidden /> {error ?? problem}
        </p>
      )}
      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending || Boolean(problem)}>
        {pending ? "Setting the test…" : later ? "Set the test" : "Open the test now"}
      </button>
      {students === 0 && <p className="field__hint">Nobody has joined this class yet. Students who join before it closes can still take it.</p>}
    </form>
  );
}

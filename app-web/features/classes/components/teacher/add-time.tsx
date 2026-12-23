"use client";

import { useId, useRef, useState } from "react";
import { ClockClockwise, Warning } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { addTestTime, liveProgress } from "@/features/classes/server/teacher-actions";
import { EXTRA_CHOICES, MAX_EXTRA } from "@/lib/domain/classes/extra-time";
import { plural } from "@/lib/domain/classes/labels";
import { clockWords } from "@/lib/domain/classes/schedule";
import type { LiveRow } from "@/lib/server/classes/results";
import { AddTimeStudents, canBeGiven } from "./add-time-students";
import { useAction } from "./use-action";

interface Props {
  test: { id: string; minutes: number; closesAt: string; /** Added for everyone so far. */ extra: number; times: number };
  /** `waiting`: closed for the class while someone finishes in extra time. `closed`: the answers are out. */
  mode: "open" | "waiting" | "closed";
  initial: LiveRow[];
  /** The server's clock when the page was drawn. */
  now: number;
}

const MINUTE = 60_000;
const clock = (at: number) => clockWords(new Date(at).toISOString());

/** Adds time to a test, for everyone or for the students a teacher names, saying what will happen before it does. */
export function AddTime({ test, mode, initial, now: drawnAt }: Props) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const ahead = useRef<number | null>(null);
  ahead.current ??= drawnAt - Date.now();
  const id = useId();
  const [rows, setRows] = useState(initial);
  const [now, setNow] = useState(drawnAt);
  const [everyone, setEveryone] = useState(mode === "open");
  const [picked, setPicked] = useState<string[]>([]);
  const [minutes, setMinutes] = useState<number>(15);
  const [said, setSaid] = useState<string | null>(null);
  const { pending, error, run } = useAction();

  const open = async () => {
    setRows(initial);
    setNow(Date.now() + ahead.current!);
    setPicked([]);
    setSaid(null);
    dialog.current?.showModal();
    // Someone may have started, or handed in, since the page was drawn.
    const live = await liveProgress(test.id).catch(() => null);
    if (live) setRows(live.rows);
    if (live && live.times !== test.times) router.refresh();
  };

  const forAll = everyone && mode === "open";
  const chosen = rows.filter((r) => picked.includes(r.memberId) && canBeGiven(r, minutes));
  const overMost = forAll && test.extra + minutes > MAX_EXTRA;
  const ready = forAll ? !overMost : chosen.length > 0;

  const submit = () =>
    run(
      async () => {
        const result = await addTestTime(test.id, { to: forAll ? "everyone" : chosen.map((r) => r.memberId), minutes, seen: { times: test.times, answersOut: mode === "closed" } });
        if (result.ok) setSaid(result.said);
        return result;
      },
      () => dialog.current?.close(),
    );

  return (
    <>
      <button type="button" className="btn btn--secondary" onClick={open}>
        <ClockClockwise size={18} aria-hidden /> {mode === "closed" ? "Give more time" : "Add time"}
      </button>
      <p className={mode === "closed" ? "visually-hidden" : "tch-added"} role="status">
        {said}
      </p>
      <dialog ref={dialog} className="exam-dialog tch-dialog tch-time" aria-labelledby={id}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <h2 id={id}>{mode === "closed" ? "Give students more time" : "Add time"}</h2>
          {mode === "closed" && (
            <p className="banner banner--warning">
              <Warning size={20} aria-hidden />
              <span>
                <b>The answers are already out.</b> The rest of the class can see them now and could pass them on.
              </span>
            </p>
          )}
          <div className="tch-time__body">
            {mode === "open" && (
              <fieldset className="tch-form__set">
                <legend className="field__label">Who for</legend>
                <div className="tch-picks">
                  <label className="tch-pick">
                    <input type="radio" name={`${id}-who`} checked={everyone} onChange={() => setEveryone(true)} />
                    <span>Everyone</span>
                  </label>
                  <label className="tch-pick">
                    <input type="radio" name={`${id}-who`} checked={!everyone} onChange={() => setEveryone(false)} />
                    <span>Only some students</span>
                  </label>
                </div>
              </fieldset>
            )}
            <fieldset className="tch-form__set">
              <legend className="field__label">Minutes</legend>
              <div className="tch-picks">
                {EXTRA_CHOICES.map((n) => (
                  <label key={n} className="tch-pick">
                    <input type="radio" name={`${id}-minutes`} checked={minutes === n} onChange={() => setMinutes(n)} />
                    <span className="num">{n}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {!forAll && <AddTimeStudents rows={rows} minutes={minutes} picked={picked} onPick={setPicked} />}
          </div>
          <div className="tch-time__then" aria-live="polite">
            {forAll ? <ForEveryone test={test} rows={rows} minutes={minutes} over={overMost} /> : chosen.length > 0 && <ForSome test={test} mode={mode} chosen={chosen} minutes={minutes} now={now} />}
          </div>
          {error && (
            <p className="banner banner--error" role="alert">
              <Warning size={18} aria-hidden /> {error}
            </p>
          )}
          <div className="exam-dialog__actions">
            <button type="button" className="btn btn--secondary" onClick={() => dialog.current?.close()} disabled={pending}>
              Cancel
            </button>
            <button type="submit" className="btn btn--primary" disabled={pending || !ready}>
              {pending ? "One moment…" : forAll || chosen.length === 0 ? `Add ${minutes} minutes` : `Give ${plural(chosen.length, "student")} ${minutes} minutes`}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

function ForEveryone({ test, rows, minutes, over }: { test: Props["test"]; rows: LiveRow[]; minutes: number; over: boolean }) {
  if (over) return <p>This test has had {test.extra} extra minutes, and {MAX_EXTRA / 60} hours is the most. Choose fewer, or give time only to those who need it.</p>;
  const working = rows.filter((r) => r.state === "working").length;
  return (
    <p>
      The test closes at <b className="num">{clock(Date.parse(test.closesAt) + minutes * MINUTE)}</b> instead of <span className="num">{clockWords(test.closesAt)}</span>.
      {working > 0 && ` ${working === 1 ? "The student" : `The ${working} students`} working now ${working === 1 ? "gets" : "get"} ${minutes} minutes more.`}
      {rows.some((r) => r.ranOut) && " Anyone whose own time has run out isn't let back in: choose them by name for that."}
    </p>
  );
}

function ForSome({ test, mode, chosen, minutes, now }: { test: Props["test"]; mode: Props["mode"]; chosen: LiveRow[]; minutes: number; now: number }) {
  const closes = Date.parse(test.closesAt);
  // The same sums as addForSome, to say beforehand what it will do.
  const ends = chosen.map((r) => (r.ranOut ? now : r.until ? Math.max(now, Date.parse(r.until)) : Math.max(now, closes)) + minutes * MINUTE);
  const last = Math.max(...ends);
  const short = chosen.filter((r, i) => r.state === "not-started" && ends[i]! - now < test.minutes * MINUTE).length;
  return (
    <>
      <p>
        {chosen.some((r) => r.ranOut) ? "Their time starts as soon as you confirm, so check they are ready. " : ""}
        {chosen.length === 1 ? "They have" : "The last of them has"} until <b className="num">{clock(last)}</b>, and earlier answers are kept.
      </p>
      {short > 0 && <p>{short === 1 ? "One of them hasn't" : `${short} of them haven't`} started, and would have less than the full {test.minutes} minutes.</p>}
      {mode !== "closed" && last > closes && <p>Nobody in the class sees marks or answers until then.</p>}
    </>
  );
}

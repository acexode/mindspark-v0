"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Printer, Warning } from "@phosphor-icons/react";
import type { Slip } from "@/lib/server/school-lists/slips";
import { makeSlips, startSlips } from "../server/list-actions";
import { SlipSheet } from "./slip-sheet";

export interface SlipClass {
  id: string;
  name: string;
  /** No account yet. */
  fresh: string[];
  /** Has an account nobody has used. */
  waiting: string[];
}
interface Props {
  schoolId: string;
  schoolName: string;
  /** Where the slips say to go, e.g. "https://mindspark.example". Null when this computer has no address others can reach. */
  site: string | null;
  classes: SlipClass[];
  back: string;
  /** For one student, chosen already. */
  one?: boolean;
}

const STEP = 8;
const students = (n: number) => (n === 1 ? "1 student" : `${n} students`);

/** Choose who, say parents know, watch them being made, print. Closing the page loses only the slips not printed. */
export function SlipRun({ schoolId, schoolName, site, classes, back, one }: Props) {
  const [chosen, setChosen] = useState(() => new Set(classes.filter((c) => one || c.fresh.length > 0).map((c) => c.id)));
  const [again, setAgain] = useState(Boolean(one));
  const [told, setTold] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [done, setDone] = useState(0);
  const [phase, setPhase] = useState<"choose" | "making" | "stopped" | "made">("choose");
  const [slips, setSlips] = useState<Slip[]>([]);
  const [missed, setMissed] = useState<Array<{ name: string; why: string }>>([]);
  const [printed, setPrinted] = useState(false);
  const todo = useRef<Array<{ id: string; again: boolean }>>([]);

  // What is on the page can't be read again, so leaving by accident is asked about until it has been printed.
  const unsafe = phase === "making" || (slips.length > 0 && !printed);
  useEffect(() => {
    if (!unsafe) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [unsafe]);
  useEffect(() => {
    const after = () => setPrinted(true);
    window.addEventListener("afterprint", after);
    return () => window.removeEventListener("afterprint", after);
  }, []);

  const mine = classes.filter((c) => chosen.has(c.id));
  const count = mine.reduce((n, c) => n + c.fresh.length + (again ? c.waiting.length : 0), 0);
  const waiting = mine.reduce((n, c) => n + c.waiting.length, 0);

  const carryOn = async () => {
    setPhase("making");
    setError(null);
    while (todo.current.length > 0) {
      // New log-ins and lost slips are asked for separately: only a lost slip may replace a password.
      const kind = todo.current[0]!.again;
      const next = todo.current.filter((t) => t.again === kind).slice(0, STEP);
      const result = await makeSlips(schoolId, next.map((t) => t.id), kind).catch(() => null);
      if (!result?.ok) {
        // If only the answer was lost, those log-ins exist with passwords nobody saw, so they are asked for as lost slips.
        if (!result) todo.current = todo.current.map((t) => (next.includes(t) ? { ...t, again: true } : t));
        setError(result ? result.message : "We lost the connection. What you have so far is safe on this page.");
        setPhase("stopped");
        return;
      }
      todo.current = todo.current.filter((t) => !next.includes(t));
      setSlips((s) => [...s, ...result.results.flatMap((r) => (r.ok ? [r.slip] : []))]);
      setMissed((m) => [...m, ...result.results.flatMap((r) => (r.ok ? [] : [{ name: r.name || "A student", why: r.why }]))]);
      setDone((n) => n + next.length);
    }
    setPhase("made");
  };

  const begin = async () => {
    const list = mine.flatMap((c) => [...c.fresh.map((id) => ({ id, again: false })), ...(again ? c.waiting.map((id) => ({ id, again: true })) : [])]);
    const result = await startSlips(schoolId, list.length, told).catch(() => ({ ok: false as const, message: "That didn't reach us. Check your connection and try again." }));
    if (!result.ok) return setError(result.message);
    todo.current = list;
    setTotal(list.length);
    await carryOn();
  };

  const failure = error && (
    <p className="banner banner--error" role="alert">
      <Warning size={20} aria-hidden /> {error}
    </p>
  );

  if (phase === "choose") {
    return (
      <div className="sl-run no-print">
        {failure}
        {one && classes.length === 0 && <p className="sl-none">This student already uses Mindspark, so there is no slip to print.</p>}
        <fieldset className="sl-choose" hidden={one}>
          <legend>Which classes?</legend>
          <ul>
            {classes.map((c) => (
              <li key={c.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={chosen.has(c.id)}
                    disabled={c.fresh.length + c.waiting.length === 0}
                    onChange={(e) => setChosen((s) => new Set(e.target.checked ? [...s, c.id] : [...s].filter((x) => x !== c.id)))}
                  />
                  <b>{c.name}</b>
                  <span>{c.fresh.length > 0 ? `${c.fresh.length} with no log-in` : c.waiting.length > 0 ? "All have a log-in" : "Nothing to print"}</span>
                  <span>{c.waiting.length > 0 && `${c.waiting.length} not used yet`}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        {waiting > 0 && !one && (
          <label className="checkbox">
            <input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} />
            <span>Print new slips for the {students(waiting)} who {waiting === 1 ? "hasn't" : "haven't"} logged in yet. The slips they have stop working.</span>
          </label>
        )}
        <label className="checkbox sl-told">
          <input type="checkbox" checked={told} onChange={(e) => setTold(e.target.checked)} />
          <span>
            <b>The school has told parents</b> that their children are getting Mindspark accounts, and how to reach the school if they object. This is kept in the school&apos;s record with your name.
          </span>
        </label>
        <div className="sl-bar">
          <p>{count === 0 ? classes.some((c) => c.waiting.length > 0) ? "Everyone in these classes has a log-in already." : "Nobody in these classes needs a slip." : count > 60 ? `This takes about ${Math.max(1, Math.round((count * 0.25) / 60))} ${Math.round((count * 0.25) / 60) <= 1 ? "minute" : "minutes"}. Keep the page open.` : "The passwords are shown once, so have a printer ready."}</p>
          <button type="button" className="btn btn--primary" disabled={count === 0 || !told} onClick={() => void begin()}>
            {count === 0 ? "Make log-ins" : `Make ${count === 1 ? "1 slip" : `${count} slips`}`}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="sl-run">
      <div className="sl-run__top no-print">
        {failure}
        {phase !== "made" ? (
          <div className="sl-progress">
            <p role="status">
              <b>
                {done} of {total}
              </b>{" "}
              {phase === "making" ? "made. You can start reading the first ones below." : "made."}
            </p>
            <progress max={total} value={done} aria-label="Log-ins made" />
            {phase === "stopped" && (
              <button type="button" className="btn btn--primary" onClick={() => void carryOn()}>
                Carry on
              </button>
            )}
          </div>
        ) : (
          <div className="sl-ready">
            <div>
              <h2>{slips.length === 1 ? "1 slip is ready" : `${slips.length} slips are ready`}</h2>
              <p>
                <b>Print them before you leave this page.</b> Passwords and codes aren&apos;t kept, so they can&apos;t be shown again. A lost slip can be replaced until its student has logged in.
              </p>
            </div>
            <div className="sl-actions">
              <button type="button" className="btn btn--primary" onClick={() => window.print()} disabled={slips.length === 0}>
                <Printer size={18} aria-hidden /> Print
              </button>
              <Link className="btn btn--secondary" href={back} onClick={(e) => unsafe && !window.confirm("These slips haven't been printed. If you leave, the passwords on them can't be shown again.") && e.preventDefault()}>
                Finish
              </Link>
            </div>
          </div>
        )}
        {missed.length > 0 && (
          <details className="sl-missed" open>
            <summary>{missed.length === 1 ? "1 student was left out" : `${missed.length} students were left out`}</summary>
            <ul>
              {missed.map((m, i) => (
                <li key={i}>
                  <b>{m.name}</b> {m.why}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <SlipSheet slips={slips} school={schoolName} site={site} />
    </div>
  );
}

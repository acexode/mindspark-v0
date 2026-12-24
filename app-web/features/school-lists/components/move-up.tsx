"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { CaretDown, Warning } from "@phosphor-icons/react";
import { nextLevel, usualMove, type ClassMove, type Destination } from "@/lib/domain/school-lists/move-up";
import type { MoveUpClass, MoveUpSheet } from "@/lib/server/school-lists/moves";
import { moveEveryoneUp } from "../server/list-actions";

type Mark = "repeat" | "leave";
const people = (n: number) => (n === 1 ? "1 student" : `${n} students`);

const encode = (d: Destination) => (d.kind === "class" ? `class:${d.id}` : d.kind);
const decode = (v: string): Destination => (v.startsWith("class:") ? { kind: "class", id: v.slice(6) } : { kind: v as "leave" | "make" | "stay" });

/** The end of a year on one page: where each class goes, who stays or leaves, then one button that does all of it. */
export function MoveUp({ schoolId, sheet: opened }: { schoolId: string; sheet: MoveUpSheet }) {
  // The page refreshes with the new classes as soon as everyone has moved. This form is about the lists as they were opened.
  const [sheet] = useState(opened);
  const levels = useMemo(() => sheet.levels.map((l) => l.id), [sheet]);
  const full = sheet.classes.filter((c) => c.students.length > 0);
  const [to, setTo] = useState(() => new Map(full.map((c) => [c.id, usualMove(c, sheet.classes, levels)])));
  const [marks, setMarks] = useState<ReadonlyMap<string, Mark>>(new Map());
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ moved: number; left: number } | null>(null);
  const [pending, start] = useTransition();

  const nextName = (c: MoveUpClass) => {
    const level = sheet.levels.find((l) => l.id === nextLevel(c.level, levels));
    return level ? `${level.name}${c.arm ? ` ${c.arm}` : ""}` : "";
  };
  const goes = (c: MoveUpClass) => {
    const d = to.get(c.id)!;
    return d.kind === "class" ? (sheet.classes.find((x) => x.id === d.id)?.name ?? "") : d.kind === "make" ? nextName(c) : d.kind === "leave" ? "leave the school" : c.name;
  };
  const plan: ClassMove[] = full.map((c) => {
    const pick = (mark: Mark) => c.students.filter((s) => marks.get(s.id) === mark).map((s) => s.id);
    return { from: c.id, to: to.get(c.id)!, repeat: pick("repeat"), leave: pick("leave") };
  });
  const sums = plan.map((m, i) => {
    const all = full[i]!.students.length;
    const rest = all - m.repeat.length - m.leave.length;
    return { moving: m.to.kind === "class" || m.to.kind === "make" ? rest : 0, leaving: m.leave.length + (m.to.kind === "leave" ? rest : 0), staying: m.repeat.length + (m.to.kind === "stay" ? rest : 0) };
  });
  const total = (key: keyof (typeof sums)[number]) => sums.reduce((n, s) => n + s[key], 0);

  const go = () =>
    start(async () => {
      const result = await moveEveryoneUp(schoolId, plan, sheet.seen).catch(() => ({ ok: false as const, message: "That didn't reach us. Open this page again to see whether it was done." }));
      if (result.ok) setDone(result);
      else setError(result.message);
      setSure(false);
    });

  if (done) {
    return (
      <section className="sl-done" aria-labelledby="moved-title">
        <h2 id="moved-title">The new year&apos;s classes are ready</h2>
        <p>
          {people(done.moved)} moved up{done.left > 0 && ` and ${done.left} left the school`}. Students have been told. Now check who teaches each class.
        </p>
        <div className="sl-actions">
          <Link className="btn btn--primary" href={`/school/${schoolId}/classes`}>
            Check who teaches what
          </Link>
          <Link className="btn btn--secondary" href={`/school/${schoolId}/students`}>
            See the lists
          </Link>
        </div>
      </section>
    );
  }

  if (full.length === 0) return <p className="sl-none">There is nobody on your lists to move yet.</p>;

  return (
    <div className="sl-up">
      {error && (
        <p className="banner banner--error" role="alert">
          <Warning size={20} aria-hidden /> {error}
        </p>
      )}
      {!sure ? (
        <ul className="sl-up__classes">
          {full.map((c, i) => {
            const above = sheet.classes.filter((x) => x.level === nextLevel(c.level, levels));
            const usual = usualMove(c, sheet.classes, levels);
            return (
              <li key={c.id}>
                <div className="sl-up__row">
                  <h2>{c.name}</h2>
                  <span className="sl-quiet">{people(c.students.length)}</span>
                  <label htmlFor={`to-${c.id}`}>go to</label>
                  <select id={`to-${c.id}`} className="select" value={encode(to.get(c.id)!)} onChange={(e) => setTo(new Map(to).set(c.id, decode(e.target.value)))} aria-label={`Where ${c.name} goes`}>
                    {above.map((x) => (
                      <option key={x.id} value={`class:${x.id}`}>
                        {x.name}
                      </option>
                    ))}
                    {(usual.kind === "make" || !above.some((x) => x.arm.toLowerCase() === c.arm.toLowerCase())) && nextLevel(c.level, levels) && <option value="make">{nextName(c)} (new class)</option>}
                    {!nextLevel(c.level, levels) && <option value="leave">Leave the school</option>}
                    <option value="stay">Stay in {c.name}</option>
                  </select>
                </div>
                <details>
                  <summary>
                    <CaretDown size={14} weight="bold" aria-hidden /> {plan[i]!.repeat.length + plan[i]!.leave.length === 0 ? "Anyone repeating or leaving?" : [plan[i]!.repeat.length > 0 && `${plan[i]!.repeat.length} repeating`, plan[i]!.leave.length > 0 && `${plan[i]!.leave.length} leaving`].filter(Boolean).join(", ")}
                  </summary>
                  <ul className="sl-up__names">
                    {c.students.map((s) => (
                      <li key={s.id}>
                        <span id={`n-${s.id}`}>{s.name}</span>
                        <select
                          className="select select--quiet"
                          aria-labelledby={`n-${s.id}`}
                          value={marks.get(s.id) ?? ""}
                          data-marked={marks.has(s.id) || undefined}
                          onChange={(e) => {
                            const next = new Map(marks);
                            if (e.target.value) next.set(s.id, e.target.value as Mark);
                            else next.delete(s.id);
                            setMarks(next);
                          }}
                        >
                          <option value="">With the class</option>
                          <option value="repeat">Repeats</option>
                          <option value="leave">Leaves</option>
                        </select>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            );
          })}
        </ul>
      ) : (
        <section className="sl-up__check" aria-labelledby="up-check">
          <h2 id="up-check">This is what will happen</h2>
          <div className="tch-scroll" tabIndex={0} role="region" aria-labelledby="up-check">
            <table className="sl-table">
              <thead>
                <tr>
                  <th scope="col">Class now</th>
                  <th scope="col">Goes to</th>
                  <th scope="col" className="num">Moving</th>
                  <th scope="col" className="num">Staying</th>
                  <th scope="col" className="num">Leaving</th>
                </tr>
              </thead>
              <tbody>
                {full.map((c, i) => (
                  <tr key={c.id}>
                    <th scope="row">{c.name}</th>
                    <td>{goes(c)}</td>
                    <td className="num">{sums[i]!.moving || "–"}</td>
                    <td className="num">{sums[i]!.staying || "–"}</td>
                    <td className="num">{sums[i]!.leaving || "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="sl-up__means">
            <li>Teachers see the class they teach next, and no longer see students who moved on.</li>
            <li>Students who leave keep their accounts and all their learning. Staff access to them ends at once.</li>
            <li>It all happens together. To undo it, students have to be moved back one by one.</li>
          </ul>
        </section>
      )}
      <div className="sl-bar">
        <p>
          {total("moving")} moving up, {total("staying")} staying, {total("leaving")} leaving
        </p>
        {sure && (
          <button type="button" className="btn btn--secondary" disabled={pending} onClick={() => setSure(false)}>
            Go back
          </button>
        )}
        <button type="button" className="btn btn--primary" disabled={pending || total("moving") + total("leaving") === 0} onClick={() => (sure ? go() : (setSure(true), setError(null), window.scrollTo({ top: 0 })))}>
          {pending ? "Moving everyone…" : sure ? "Move everyone" : "Check it"}
        </button>
      </div>
    </div>
  );
}

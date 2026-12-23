"use client";

import { useId } from "react";
import { MAX_EXTRA } from "@/lib/domain/classes/extra-time";
import { plural } from "@/lib/domain/classes/labels";
import { clockWords } from "@/lib/domain/classes/schedule";
import type { LiveRow } from "@/lib/server/classes/results";

interface Props {
  rows: LiveRow[];
  minutes: number;
  picked: string[];
  onPick: (memberIds: string[]) => void;
}

const finished = (r: LiveRow) => r.state === "handed-in" && !r.ranOut;
export const canBeGiven = (r: LiveRow, minutes: number) => !finished(r) && (r.given ?? 0) + minutes <= MAX_EXTRA;

/** Those most likely to need it first: cut off, then never started, then still working. */
const rank = (r: LiveRow) => (r.ranOut ? 0 : r.state === "not-started" ? 1 : 2);

function standing(r: LiveRow): string {
  const where = r.ranOut ? "Time ran out" : r.state === "working" ? `Working, until ${clockWords(r.until!)}` : r.until ? `Not started, has until ${clockWords(r.until)}` : "Not started";
  return r.extra ? `${where}. Has had ${r.extra} extra minutes` : where;
}

/** Whom to give time to. Students who handed in themselves are counted but not offered. */
export function AddTimeStudents({ rows, minutes, picked, onPick }: Props) {
  const id = useId();
  const offered = rows.filter((r) => !finished(r)).sort((a, b) => rank(a) - rank(b));
  const able = offered.filter((r) => canBeGiven(r, minutes)).map((r) => r.memberId);
  const all = able.length > 0 && able.every((id) => picked.includes(id));
  const done = rows.length - offered.length;
  return (
    <div className="tch-time__who" role="group" aria-labelledby={id}>
      <div className="tch-time__head">
        <span className="field__label" id={id}>
          Students
        </span>
        {offered.length > 1 && (
          <button type="button" className="tch-time__all" onClick={() => onPick(all ? [] : able)}>
            {all ? "Choose none" : `Choose all ${able.length}`}
          </button>
        )}
      </div>
      {offered.length > 0 && (
        <ul>
          {offered.map((r) => {
            const able = canBeGiven(r, minutes);
            return (
              <li key={r.memberId}>
                <label data-off={!able || undefined}>
                  <input
                    type="checkbox"
                    disabled={!able}
                    checked={able && picked.includes(r.memberId)}
                    onChange={(e) => onPick(e.target.checked ? [...picked, r.memberId] : picked.filter((id) => id !== r.memberId))}
                  />
                  <span>
                    <b>{r.name}</b>
                    <small>{able ? standing(r) : `Has had ${r.given} minutes; ${MAX_EXTRA / 60} hours is the most`}</small>
                    {r.maySeeAnswers && <small data-warn>May have seen the answers already</small>}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {done > 0 && <p className="field__hint">{done === rows.length ? "Everyone has handed it in themselves, so nobody can go back to it." : `${plural(done, "student")} handed it in themselves, so can't go back to it.`}</p>}
    </div>
  );
}

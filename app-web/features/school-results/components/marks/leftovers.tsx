"use client";

import { useEffect, useState } from "react";
import { markText, type Line } from "@/lib/domain/school-results/entry";
import type { Marks, ResultPart } from "@/lib/domain/school-results/types";
import { sameMark } from "@/lib/domain/school-results/work-out";
import { keptKey, readKept, writeKept } from "../../lib/kept";
import type { Kept } from "../../lib/marks-desk";

interface Props {
  sheetId: string;
  subjectKey: string;
  staffId: string;
  parts: ResultPart[];
  lines: Line[];
  marks: Record<string, Marks>;
}

/** Marks typed on this computer that never got in, because the subject was closed first. Shown until somebody deals with them. */
export function Leftovers({ sheetId, subjectKey, staffId, parts, lines, marks }: Props) {
  const key = keptKey(staffId, sheetId, subjectKey);
  const [kept, setKept] = useState<Kept>({});
  useEffect(() => setKept(readKept(key)), [key]);
  const left = Object.entries(kept).flatMap(([id, { now }]) => {
    const [studentId = "", partKey = ""] = id.split("|");
    const line = lines.find((l) => l.id === studentId);
    const part = parts.find((p) => p.key === partKey);
    const there = marks[studentId]?.[partKey] ?? null;
    return line && part && !sameMark(there, now) ? [{ id, words: `${line.name}, ${part.name}: you typed ${markText(now) || "nothing"}, the school has ${markText(there) || "no mark"}` }] : [];
  });
  if (left.length === 0) return null;
  return (
    <section className="res-clash" aria-labelledby="left-title">
      <p>
        <b id="left-title">{left.length === 1 ? "1 mark you typed was not saved" : `${left.length} marks you typed were not saved`}</b>, because the subject was closed first. If they matter, ask for it to be given back: they will be filled in for you when you open this page again on this computer.
      </p>
      <ul>
        {left.slice(0, 12).map((l) => (
          <li key={l.id}>
            <span>{l.words}</span>
          </li>
        ))}
        {left.length > 12 && (
          <li>
            <span>and {left.length - 12} more</span>
          </li>
        )}
      </ul>
      <button
        type="button"
        className="btn btn--secondary btn--sm"
        onClick={() => {
          writeKept(key, {});
          setKept({});
        }}
      >
        I don&apos;t need these
      </button>
    </section>
  );
}

"use client";

import type { Line } from "@/lib/domain/school-results/entry";
import { markText } from "@/lib/domain/school-results/entry";
import type { ResultPart } from "@/lib/domain/school-results/types";
import type { Clash, MarksDesk } from "../../lib/marks-desk";

/** Two people wrote in one cell. Neither mark is dropped until somebody says which is right. */
export function Clashes({ clashes, desk, lines, parts }: { clashes: Clash[]; desk: MarksDesk; lines: Line[]; parts: ResultPart[] }) {
  if (clashes.length === 0) return null;
  return (
    <section className="res-clash" role="alert" aria-label="Changed by somebody else">
      <p>
        <b>Someone else changed {clashes.length === 1 ? "a mark" : "some marks"} while you were typing.</b> Which is right?
      </p>
      <ul>
        {clashes.map((c) => {
          const [studentId, partKey] = c.id.split("|");
          const [mine, theirs] = [markText(c.mine) || "no mark", markText(c.theirs) || "no mark"];
          const where = `${lines.find((l) => l.id === studentId)?.name}, ${parts.find((p) => p.key === partKey)?.name}`;
          return (
            <li key={c.id}>
              <span>{where}</span>
              <button type="button" className="btn btn--secondary btn--sm" aria-label={`${where}: keep theirs, ${theirs}`} onClick={() => desk.settle(c, "theirs")}>
                Theirs: {theirs}
              </button>
              <button type="button" className="btn btn--secondary btn--sm" aria-label={`${where}: use mine, ${mine}`} onClick={() => desk.settle(c, "mine")}>
                Mine: {mine}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

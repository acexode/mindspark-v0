"use client";

import { useState } from "react";
import { chooseDrive } from "@/features/school-server/server/actions";
import { sizeWords, whenWords } from "@/lib/domain/school-server/words";
import type { Drive, ServerFacts } from "@/lib/server/hub/facts";
import { Said } from "./said";
import { useSaid } from "./use-said";

const letter = (path: string) => path.slice(0, 2);

export function CopyDrive({ copies, drives, now }: { copies: ServerFacts["copies"]; drives: Drive[]; now: number }) {
  const { pending, said, run } = useSaid();
  const [picked, setPicked] = useState(drives[0]?.path ?? "");
  const { drive, driveThere, driveAt } = copies;
  return (
    <div className="srv-set">
      <h3>On another drive too</h3>
      {drive ? (
        <>
          <p>
            {driveThere ? `Every copy also goes on drive ${letter(drive)}.` : `Drive ${letter(drive)} isn't plugged in, so new copies are on this computer only.`}
            {driveAt && ` It last got one ${whenWords(driveAt, now)}.`}
          </p>
          <button type="button" className="btn btn--secondary btn--sm" disabled={pending} onClick={() => run(() => chooseDrive(""))}>
            Stop copying to it
          </button>
        </>
      ) : drives.length > 0 ? (
        <>
          <p>A copy on this computer is lost if the computer is. Put them on a memory stick or another disk as well.</p>
          <div className="srv-set__row">
            <select className="select" aria-label="Drive" value={picked} onChange={(e) => setPicked(e.target.value)}>
              {drives.map((d) => (
                <option key={d.path} value={d.path}>
                  Drive {letter(d.path)} ({sizeWords(d.free)} free)
                </option>
              ))}
            </select>
            <button type="button" className="btn btn--secondary" disabled={pending} onClick={() => run(() => chooseDrive(picked || drives[0]!.path))}>
              {pending ? "Copying…" : "Copy to this drive"}
            </button>
          </div>
        </>
      ) : (
        <p>A copy on this computer is lost if the computer is. Plug in a memory stick, then reload this page.</p>
      )}
      <Said said={said} />
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import type { Route } from "next";

/** Whose sheet to print. `at` is the page's own address. */
export function PickStudent({ at, students, now }: { at: string; students: Array<{ id: string; name: string }>; now: string }) {
  const router = useRouter();
  return (
    <div className="rc-pick">
      <label htmlFor="rc-student">Print for</label>
      <select id="rc-student" className="select" value={now} onChange={(e) => router.push((e.target.value ? `${at}?student=${e.target.value}` : at) as Route)}>
        <option value="">Everyone in the class</option>
        {students.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </div>
  );
}

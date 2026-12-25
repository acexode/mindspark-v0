"use client";

import { useRouter } from "next/navigation";

interface When {
  year: string;
  term: number;
  words: string;
}
/** Which term's results to look at. */
export function TermPicker({ at, now, others }: { at: string; now: When; others: When[] }) {
  const router = useRouter();
  const key = (w: When) => `${w.year}|${w.term}`;
  return (
    <label className="res-term">
      <span>Term</span>
      <select
        className="select"
        value={key(now)}
        onChange={(e) => {
          const [year, term] = e.target.value.split("|");
          router.push(`${at}?year=${encodeURIComponent(year!)}&term=${term}`);
        }}
      >
        {[now, ...others].map((w) => (
          <option key={key(w)} value={key(w)}>
            {w.words}
          </option>
        ))}
      </select>
    </label>
  );
}

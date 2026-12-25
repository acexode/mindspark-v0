import type { PartMark, PartTicks } from "./types";

/** The marks on screen while the student ticks. The server works them out again from the question itself. */
interface Shown {
  key: string;
  mark: Pick<PartMark, "marks">;
  scheme: { working: ReadonlyArray<{ marks: number }>; tickable: readonly number[] } | null;
}

export function toggled(ticks: PartTicks, key: string, line: number): PartTicks {
  const now = ticks[key] ?? [];
  return { ...ticks, [key]: now.includes(line) ? now.filter((n) => n !== line) : [...now, line].sort((a, b) => a - b) };
}

export function earnedOf(parts: readonly Shown[], ticks: PartTicks): { computer: number; ticked: number } {
  return parts.reduce(
    (sum, { key, mark, scheme }) => ({
      computer: sum.computer + mark.marks,
      ticked: sum.ticked + (ticks[key] ?? []).reduce((n, line) => n + (scheme?.tickable.includes(line) ? scheme.working[line]!.marks : 0), 0),
    }),
    { computer: 0, ticked: 0 },
  );
}

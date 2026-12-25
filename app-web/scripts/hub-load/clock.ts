/** Every wait, by what was waited for. */
export class Clock {
  private readonly waits = new Map<string, { ms: number[]; failed: number }>();

  took(what: string, ms: number, ok: boolean): void {
    const row = this.waits.get(what) ?? { ms: [], failed: 0 };
    row.ms.push(ms);
    if (!ok) row.failed += 1;
    this.waits.set(what, row);
  }

  table(): string {
    const at = (sorted: number[], part: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))]!;
    const rows = [...this.waits].map(([what, { ms, failed }]) => {
      const sorted = ms.toSorted((a, b) => a - b);
      return [what, String(ms.length), ...[at(sorted, 0.5), at(sorted, 0.95), sorted.at(-1)!].map((n) => `${(n / 1000).toFixed(2)} s`), String(failed)];
    });
    const all = [["", "times", "median", "95 in 100", "slowest", "failed"], ...rows];
    const widths = all[0]!.map((_, i) => Math.max(...all.map((r) => r[i]!.length)));
    return all.map((r) => r.map((cell, i) => (i === 0 ? cell.padEnd(widths[i]!) : cell.padStart(widths[i]!))).join("   ")).join("\n");
  }

  get failures(): number {
    return [...this.waits.values()].reduce((sum, r) => sum + r.failed, 0);
  }
}

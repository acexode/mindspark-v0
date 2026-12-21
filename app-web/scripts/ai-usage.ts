/**
 * Online model usage on the operator's key, from whichever store the app uses (MINDSPARK_STORE).
 *
 *   npm run ai:usage              # today, the last 7 days, and the 10 profiles that cost most this week
 *   npm run ai:usage -- --days 30 # a longer window
 *
 * Profiles are shown by id only. Costs are estimates from the price table in lib/domain/ai-usage/prices.ts;
 * the provider's own bill is the truth. Calls on a student's own key and the local model are not recorded.
 */
import { lagosDay, lastDays } from "../lib/domain/ai-usage/day";
import { readLimits } from "../lib/domain/ai-usage/limits";
import { formatUsd } from "../lib/domain/ai-usage/prices";
import { openDb } from "../lib/server/db/client";
import { fileDataDir, storeMode } from "../lib/server/db/config";
import { createDbUsageRepo, createFileUsageRepo, type UsageRepo } from "../lib/server/ai/usage/usage-repo";

function argValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  return index === -1 ? undefined : process.argv[index + 1];
}

const n = (value: number) => value.toLocaleString("en");
const row = (cells: string[], widths: number[]) => cells.map((c, i) => (i === 0 ? c.padEnd(widths[i]) : c.padStart(widths[i]))).join("  ");

async function main(): Promise<void> {
  const days = Math.max(1, Math.min(90, Number(argValue("--days")) || 7));
  const mode = storeMode();
  const handle = mode === "db" ? await openDb() : null;
  const repo: UsageRepo = handle ? createDbUsageRepo(async () => handle.db) : createFileUsageRepo(fileDataDir);

  try {
    const today = lagosDay();
    const window = lastDays(today, days);
    const totals = await repo.dayTotals(window);
    const limits = readLimits(process.env);
    const todayTotal = totals.find((t) => t.day === today);

    console.log(`\nOnline model usage (${mode} store), Lagos days. Estimated costs.\n`);
    const spent = todayTotal?.costMicros ?? 0;
    const cap = limits.globalDaily > 0 ? ` of the ${formatUsd(limits.globalDaily)} daily ceiling (${Math.round((spent / limits.globalDaily) * 100)}%)` : " (no daily ceiling set)";
    console.log(`Today ${today}: ${formatUsd(spent)}${cap}, ${n(todayTotal?.calls ?? 0)} calls, ${n(todayTotal?.profiles ?? 0)} students.\n`);

    const widths = [12, 8, 9, 13, 13, 10];
    console.log(row(["Day", "Students", "Calls", "Input tok.", "Output tok.", "Cost"], widths));
    for (const day of window) {
      const t = totals.find((x) => x.day === day);
      console.log(row([day, n(t?.profiles ?? 0), n(t?.calls ?? 0), n(t?.inputTokens ?? 0), n(t?.outputTokens ?? 0), formatUsd(t?.costMicros ?? 0)], widths));
    }
    const sum = totals.reduce((s, t) => s + t.costMicros, 0);
    console.log(row([`${days} days`, "", n(totals.reduce((s, t) => s + t.calls, 0)), "", "", formatUsd(sum)], widths));

    const top = await repo.topProfiles(window[0], today, 10);
    console.log(`\nTop ${top.length} profiles by cost, ${window[0]} to ${today}:`);
    if (top.length === 0) console.log("  (none)");
    for (const p of top) console.log(`  ${p.profileId.padEnd(40)} ${formatUsd(p.costMicros).padStart(10)}  ${n(p.calls).padStart(6)} calls`);
    console.log("");
  } finally {
    await handle?.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import type { Db } from "@/lib/server/db/client";
import { aiUsage } from "@/lib/server/db/schema";

/** One day's use by one profile of one feature. Counts and an estimated cost only, never text. */
export interface UsageRow {
  day: string;
  profileId: string;
  feature: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
}

export type UsageTotals = Omit<UsageRow, "day" | "profileId" | "feature">;
export type DayTotals = UsageTotals & { day: string; profiles: number };
export type ProfileTotals = UsageTotals & { profileId: string };

export interface UsageRepo {
  /** Adds the counts to the row for that day, profile and feature (created if missing). */
  add(row: UsageRow): Promise<void>;
  forProfileDay(profileId: string, day: string): Promise<UsageRow[]>;
  /** Everyone's spend on one day, in micros. */
  dayCost(day: string): Promise<number>;
  /** Totals for each of `days` that has any use. */
  dayTotals(days: readonly string[]): Promise<DayTotals[]>;
  /** The `limit` profiles that cost most from `from` to `to` (inclusive), most first. */
  topProfiles(from: string, to: string, limit: number): Promise<ProfileTotals[]>;
  /** Deletes every row for the profile (deleting a student). */
  removeProfile(profileId: string): Promise<void>;
  hasProfile(profileId: string): Promise<boolean>;
}

const zero = (): UsageTotals => ({ calls: 0, inputTokens: 0, outputTokens: 0, costMicros: 0 });
const plus = (a: UsageTotals, b: UsageTotals): UsageTotals => ({
  calls: a.calls + b.calls,
  inputTokens: a.inputTokens + b.inputTokens,
  outputTokens: a.outputTokens + b.outputTokens,
  costMicros: a.costMicros + b.costMicros,
});
const totalsOf = (row: UsageTotals): UsageTotals => ({ calls: row.calls, inputTokens: row.inputTokens, outputTokens: row.outputTokens, costMicros: row.costMicros });

/** Rows older than this are dropped from the file store when it is written; the database keeps them. */
const FILE_KEEP_DAYS = 62;

/** `.dev-data/ai-usage.json`: a list of rows, written whole (one server process, as every file store). */
export function createFileUsageRepo(dataDir: () => string): UsageRepo {
  const file = () => path.join(dataDir(), "ai-usage.json");
  const readAll = (): UsageRow[] => {
    if (!existsSync(file())) return [];
    try {
      const parsed = JSON.parse(readFileSync(file(), "utf-8")) as { rows?: UsageRow[] };
      return Array.isArray(parsed.rows) ? parsed.rows : [];
    } catch {
      return [];
    }
  };
  const writeAll = (rows: UsageRow[]) => {
    mkdirSync(dataDir(), { recursive: true });
    const newest = rows.reduce((max, r) => (r.day > max ? r.day : max), "");
    const cutoff = newest ? new Date(Date.parse(`${newest}T00:00:00Z`) - FILE_KEEP_DAYS * 86_400_000).toISOString().slice(0, 10) : "";
    const tmp = `${file()}.tmp`;
    writeFileSync(tmp, `${JSON.stringify({ rows: rows.filter((r) => r.day >= cutoff) })}\n`);
    renameSync(tmp, file());
  };
  const inRange = (from: string, to: string) => readAll().filter((r) => r.day >= from && r.day <= to);

  return {
    add: async (row) => {
      const rows = readAll();
      const existing = rows.find((r) => r.day === row.day && r.profileId === row.profileId && r.feature === row.feature);
      if (existing) Object.assign(existing, plus(totalsOf(existing), totalsOf(row)));
      else rows.push({ ...row });
      writeAll(rows);
    },
    forProfileDay: async (profileId, day) => readAll().filter((r) => r.profileId === profileId && r.day === day),
    dayCost: async (day) => readAll().reduce((sum, r) => (r.day === day ? sum + r.costMicros : sum), 0),
    dayTotals: async (days) => {
      const rows = readAll();
      return days
        .map((day) => {
          const ofDay = rows.filter((r) => r.day === day);
          return { day, profiles: new Set(ofDay.map((r) => r.profileId)).size, ...ofDay.reduce((t, r) => plus(t, totalsOf(r)), zero()) };
        })
        .filter((t) => t.calls > 0);
    },
    topProfiles: async (from, to, limit) => {
      const byProfile = new Map<string, UsageTotals>();
      for (const r of inRange(from, to)) byProfile.set(r.profileId, plus(byProfile.get(r.profileId) ?? zero(), totalsOf(r)));
      return [...byProfile.entries()]
        .map(([profileId, t]) => ({ profileId, ...t }))
        .sort((a, b) => b.costMicros - a.costMicros)
        .slice(0, limit);
    },
    removeProfile: async (profileId) => {
      const rows = readAll();
      if (rows.some((r) => r.profileId === profileId)) writeAll(rows.filter((r) => r.profileId !== profileId));
    },
    hasProfile: async (profileId) => readAll().some((r) => r.profileId === profileId),
  };
}

export function createDbUsageRepo(getDb: () => Promise<Db>): UsageRepo {
  const sums = {
    calls: sql<number>`coalesce(sum(${aiUsage.calls}), 0)`.mapWith(Number),
    inputTokens: sql<number>`coalesce(sum(${aiUsage.inputTokens}), 0)`.mapWith(Number),
    outputTokens: sql<number>`coalesce(sum(${aiUsage.outputTokens}), 0)`.mapWith(Number),
    costMicros: sql<number>`coalesce(sum(${aiUsage.costMicros}), 0)`.mapWith(Number),
  };
  return {
    add: async (row) => {
      await (await getDb())
        .insert(aiUsage)
        .values(row)
        .onConflictDoUpdate({
          target: [aiUsage.day, aiUsage.profileId, aiUsage.feature],
          set: {
            calls: sql`${aiUsage.calls} + ${row.calls}`,
            inputTokens: sql`${aiUsage.inputTokens} + ${row.inputTokens}`,
            outputTokens: sql`${aiUsage.outputTokens} + ${row.outputTokens}`,
            costMicros: sql`${aiUsage.costMicros} + ${row.costMicros}`,
            updatedAt: sql`now()`,
          },
        });
    },
    forProfileDay: async (profileId, day) => {
      const rows = await (await getDb())
        .select()
        .from(aiUsage)
        .where(and(eq(aiUsage.profileId, profileId), eq(aiUsage.day, day)));
      return rows.map((r) => ({ day: r.day, profileId: r.profileId, feature: r.feature, calls: r.calls, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costMicros: r.costMicros }));
    },
    dayCost: async (day) => {
      const [row] = await (await getDb()).select({ cost: sums.costMicros }).from(aiUsage).where(eq(aiUsage.day, day));
      return row?.cost ?? 0;
    },
    dayTotals: async (days) => {
      if (days.length === 0) return [];
      const rows = await (await getDb())
        .select({ day: aiUsage.day, profiles: sql<number>`count(distinct ${aiUsage.profileId})`.mapWith(Number), ...sums })
        .from(aiUsage)
        .where(inArray(aiUsage.day, [...days]))
        .groupBy(aiUsage.day)
        .orderBy(aiUsage.day);
      return rows;
    },
    topProfiles: async (from, to, limit) => {
      return (await getDb())
        .select({ profileId: aiUsage.profileId, ...sums })
        .from(aiUsage)
        .where(and(gte(aiUsage.day, from), lte(aiUsage.day, to)))
        .groupBy(aiUsage.profileId)
        .orderBy(desc(sums.costMicros))
        .limit(limit);
    },
    removeProfile: async (profileId) => {
      await (await getDb()).delete(aiUsage).where(eq(aiUsage.profileId, profileId));
    },
    hasProfile: async (profileId) => {
      const rows = await (await getDb()).select({ day: aiUsage.day }).from(aiUsage).where(eq(aiUsage.profileId, profileId)).limit(1);
      return rows.length > 0;
    },
  };
}

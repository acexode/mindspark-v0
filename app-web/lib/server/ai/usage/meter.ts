import "server-only";
import { lagosDay } from "@/lib/domain/ai-usage/day";
import { decideBudget, globalAlertLevel, readLimits, type AiFeature, type LimitKind } from "@/lib/domain/ai-usage/limits";
import { costMicros, formatUsd } from "@/lib/domain/ai-usage/prices";
import type { EducationLevel } from "@/lib/domain/student/types";
import { currentProfileId } from "@/lib/server/auth";
import { readProfile } from "@/lib/server/profile/store";
import type { TutorProvider } from "../providers";
import { meteredModel, type CallUsage } from "./metered-model";
import { usageRepo } from "./store";

/**
 * The one door for online model calls on the operator's key. Every feature asks here for its providers:
 * - providers the operator pays for come back wrapped, so each finished call is recorded (per profile, Lagos day
 *   and feature: calls, tokens and an estimated cost; never text);
 * - when the student's allowance for that feature, or the whole app's daily ceiling, is used up they are left out,
 *   and `limited` says which, so the feature can fall back to what works without a model and say so kindly.
 * A student's own saved key and the local model pass through untouched: they cost the operator nothing, so they
 * are neither limited nor recorded (a student's use of their own key is theirs, not ours to log).
 */
export interface Metered {
  providers: TutorProvider[];
  /** Set when operator-paid providers were left out because a limit was met. */
  limited: LimitKind | null;
}

export interface MeterOptions {
  /** Defaults to the signed-in or guest profile of this request. Null counts as one shared "anonymous" allowance. */
  profileId?: string | null;
  /** Defaults to the profile's level; "secondary" when unknown. */
  level?: EducationLevel;
  env?: Record<string, string | undefined>;
}

const ANONYMOUS = "anonymous";
/** How long one process trusts its reading of everyone's spend today before asking the store again. */
const GLOBAL_REFRESH_MS = 30_000;

let globalSpend: { day: string; micros: number; readAt: number } | null = null;
const warned = new Map<string, "alert" | "cap">();

async function globalToday(day: string): Promise<number> {
  if (globalSpend && globalSpend.day === day && Date.now() - globalSpend.readAt < GLOBAL_REFRESH_MS) return globalSpend.micros;
  const micros = await usageRepo().dayCost(day);
  globalSpend = { day, micros, readAt: Date.now() };
  return micros;
}

/** One clear line for the operator, once per day and level per process. No email is sent. */
function warnOperator(day: string, micros: number, env: Record<string, string | undefined>): void {
  const limits = readLimits(env);
  const level = globalAlertLevel(micros, limits);
  if (level === "none" || warned.get(day) === level || (warned.get(day) === "cap" && level === "alert")) return;
  warned.set(day, level);
  const share = Math.round((micros / limits.globalDaily) * 100);
  console.warn(
    level === "cap"
      ? `[ai-usage] CEILING REACHED: online model spend today (${day}, Lagos) is ${formatUsd(micros)}, ${share}% of AI_GLOBAL_DAILY_USD=${formatUsd(limits.globalDaily)}. Online calls are off for everyone until midnight Lagos time.`
      : `[ai-usage] WARNING: online model spend today (${day}, Lagos) is ${formatUsd(micros)}, ${share}% of AI_GLOBAL_DAILY_USD=${formatUsd(limits.globalDaily)}.`,
  );
}

async function safely<T>(read: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await read();
  } catch {
    return fallback; // outside a request (scripts, tests) there is no cookie to read
  }
}

/** Records one finished call. Never throws into the caller; a failed write is logged without detail. */
export function recordCall(profileId: string, feature: AiFeature, modelId: string, usage: CallUsage): void {
  const day = lagosDay();
  const cost = costMicros(modelId, usage.inputTokens, usage.outputTokens);
  if (globalSpend?.day === day) globalSpend.micros += cost;
  void usageRepo()
    .add({ day, profileId, feature, calls: 1, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, costMicros: cost })
    .then(() => (globalSpend?.day === day ? warnOperator(day, globalSpend.micros, process.env) : undefined))
    .catch((error: unknown) => console.warn(`[ai-usage] could not record a call: ${error instanceof Error ? error.name : "unknown error"}`));
}

export async function meter(feature: AiFeature, all: readonly TutorProvider[], options: MeterOptions = {}): Promise<Metered> {
  if (!all.some((p) => p.billing === "operator")) return { providers: [...all], limited: null };

  const env = options.env ?? process.env;
  const profileId = (options.profileId !== undefined ? options.profileId : await safely(currentProfileId, null)) ?? ANONYMOUS;
  const level = options.level ?? (await safely(async () => (await readProfile())?.educationLevel, undefined)) ?? "secondary";
  const day = lagosDay();

  let decision: ReturnType<typeof decideBudget> = { allowed: true };
  try {
    const [rows, everyone] = await Promise.all([usageRepo().forProfileDay(profileId, day), globalToday(day)]);
    const byFeature: Partial<Record<AiFeature, number>> = {};
    for (const row of rows) byFeature[row.feature as AiFeature] = (byFeature[row.feature as AiFeature] ?? 0) + row.costMicros;
    warnOperator(day, everyone, env);
    decision = decideBudget(feature, level, { byFeature, globalToday: everyone }, readLimits(env));
  } catch (error) {
    // The store is unreachable: allow the call (the app is failing anyway) and say so in the log.
    console.warn(`[ai-usage] could not read usage; allowing the call: ${error instanceof Error ? error.name : "unknown error"}`);
  }

  if (!decision.allowed) {
    const rest = all.filter((p) => p.billing !== "operator");
    // With their own key still in the chain, the student is not limited by our budget and is not told they are.
    return { providers: rest, limited: rest.some((p) => p.billing === "student") ? null : decision.kind };
  }
  return {
    providers: all.map((p) => (p.billing === "operator" ? { ...p, model: meteredModel(p.model, (usage) => recordCall(profileId, feature, p.modelId, usage)) } : p)),
    limited: null,
  };
}

/** Tests only: forget the cached global reading and the warnings already logged. */
export function resetMeterForTests(): void {
  globalSpend = null;
  warned.clear();
}

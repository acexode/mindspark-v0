"use server";

import type { StoredCoachSummary } from "@/lib/domain/exam-analytics/summary";
import { aiMarkingAvailable as onlineModelAvailable } from "@/lib/server/ai/theory-marking";
import { isCurrentSummary, summaryFacts, writeCoachSummary } from "@/lib/server/exams/coach-summary";
import { ssceAccess } from "@/lib/server/ssce/access";
import { ssceCoachTrend, ssceCoachView, ssceSessionMeta } from "@/lib/server/ssce/coach";
import { getSsceMock, updateSsceMockWith } from "@/lib/server/ssce/mock-store";
import { utmeAccess } from "@/lib/server/utme/access";
import { utmeCoachTrend, utmeCoachView, utmePaperName } from "@/lib/server/utme/coach";
import { getMock, updateMockWith } from "@/lib/server/utme/mock-store";

export type SummaryResult = { ok: true; summary: StoredCoachSummary } | { ok: false };

/** Requests already running, so two tabs on the same paper make one call. */
const running = new Map<string, Promise<SummaryResult>>();

function once(key: string, fn: () => Promise<SummaryResult>): Promise<SummaryResult> {
  const existing = running.get(key);
  if (existing) return existing;
  const p = fn().finally(() => running.delete(key));
  running.set(key, p);
  return p;
}

/**
 * The AI-written paragraph for a marked UTME mock: the stored one if it was written by the current prompt, else a
 * new one, stored on the session. Built on the server from the session; the browser only names the paper.
 */
export async function requestUtmeCoachSummary(id: string): Promise<SummaryResult> {
  const access = await utmeAccess();
  if (!access.ok) return { ok: false };
  return once(`utme:${access.profileId}:${id}`, async () => {
    const session = await getMock(access.profileId, id);
    if (!session?.submittedAt) return { ok: false };
    if (isCurrentSummary(session.coachSummary)) return { ok: true, summary: session.coachSummary };
    if (!(await onlineModelAvailable())) return { ok: false };
    const view = utmeCoachView(session, access.profile);
    if (!view) return { ok: false };
    const { reading } = await utmeCoachTrend(access.profileId, session);
    const summary = await writeCoachSummary(summaryFacts(view, utmePaperName(session), reading));
    if (!summary) return { ok: false };
    await updateMockWith(access.profileId, id, (fresh) => ({ result: null, write: fresh ? { ...fresh, coachSummary: summary } : undefined }));
    return { ok: true, summary };
  });
}

export async function requestSsceCoachSummary(id: string): Promise<SummaryResult> {
  const access = await ssceAccess();
  if (!access.ok) return { ok: false };
  return once(`ssce:${access.profileId}:${id}`, async () => {
    const session = await getSsceMock(access.profileId, id);
    if (!session?.submittedAt) return { ok: false };
    if (isCurrentSummary(session.coachSummary)) return { ok: true, summary: session.coachSummary };
    if (!(await onlineModelAvailable())) return { ok: false };
    const view = ssceCoachView(session, access.profile);
    const meta = ssceSessionMeta(session);
    if (!view || !meta) return { ok: false };
    const { reading } = await ssceCoachTrend(access.profileId, session);
    const summary = await writeCoachSummary(summaryFacts(view, `WAEC/NECO ${meta.name} objective paper`, reading));
    if (!summary) return { ok: false };
    await updateSsceMockWith(access.profileId, id, (fresh) => ({ result: null, write: fresh ? { ...fresh, coachSummary: summary } : undefined }));
    return { ok: true, summary };
  });
}

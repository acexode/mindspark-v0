import { LEARNING_KINDS, type AccountHoldings, type RestorePlan } from "@/lib/domain/portable/restore-plan";
import type { ExportPayload } from "@/lib/domain/portable/payload";
import { accountForProfile } from "@/lib/server/auth";
import { appendEvidence, clearEvidenceFor, readEvidence } from "@/lib/server/evidence/store";
import { clearMaterialsFor, listMaterials, restoreMaterials, type StoredMaterial } from "@/lib/server/materials/store";
import { readProfileById, writeProfileById } from "@/lib/server/profile/store";
import { clearSsceMocksFor, listSsceMocks, saveSsceMock, type SsceMockSession } from "@/lib/server/ssce/mock-store";
import { clearAttemptsFor, listAttempts, saveAttempt } from "@/lib/server/teach-back/attempts";
import { clearMocksFor, listMocks, saveMock, type MockSession } from "@/lib/server/utme/mock-store";
import type { TeachBackAttempt } from "@/lib/domain/teach-back/types";

/**
 * Reads everything one profile has in every store, and writes an import back into them. Profile ids are always
 * the caller's (from lib/server/auth): nothing in a file chooses where it is written.
 *
 * The student's own tutor API key is deliberately not read here, and nothing from the sign-in tables is.
 */
// Unchecked: the export is validated against the file schema before it is written, like an import.
export async function collectExport(profileId: string): Promise<Record<keyof ExportPayload, unknown>> {
  const [profile, evidence, materials, utme, ssce, teachBack, account] = await Promise.all([
    readProfileById(profileId),
    readEvidence(profileId),
    listMaterials(profileId),
    listMocks(profileId),
    listSsceMocks(profileId),
    listAttempts(profileId),
    accountForProfile(profileId),
  ]);
  return {
    profile,
    evidence,
    materials,
    sessions: { "utme-mocks": utme, "ssce-mocks": ssce, "teach-back": teachBack },
    account: account ? { kind: account.kind, signInName: account.signInName, createdAt: account.createdAt } : null,
  };
}

export async function holdingsOf(profileId: string): Promise<AccountHoldings> {
  const [profile, events, materials, utme, ssce, teachBack] = await Promise.all([
    readProfileById(profileId),
    readEvidence(profileId, { kinds: LEARNING_KINDS }),
    listMaterials(profileId),
    listMocks(profileId),
    listSsceMocks(profileId),
    listAttempts(profileId),
  ]);
  return { profile, learningEvents: events.length, materials: materials.length, sessions: utme.length + ssce.length + teachBack.length };
}

/** Rows per insert: Postgres allows 65,535 parameters in one statement and an event takes 5. */
const EVENT_CHUNK = 2_000;

/**
 * Carries out a restore plan into an account the caller has checked is empty. Everything except the profile is
 * written first and the profile last, so a failure part-way leaves the old profile in place; the other stores are
 * then cleared (they were empty before), and the student can simply try again.
 */
export async function applyRestore(profileId: string, plan: RestorePlan): Promise<void> {
  try {
    for (let i = 0; i < plan.events.length; i += EVENT_CHUNK) await appendEvidence(profileId, plan.events.slice(i, i + EVENT_CHUNK));
    await restoreMaterials(profileId, plan.materials as StoredMaterial[]);
    for (const session of plan.sessions["utme-mocks"]) await saveMock(profileId, session as unknown as MockSession);
    for (const session of plan.sessions["ssce-mocks"]) await saveSsceMock(profileId, session as unknown as SsceMockSession);
    for (const attempt of plan.sessions["teach-back"]) await saveAttempt(profileId, attempt as unknown as TeachBackAttempt);
    // The account's own agreement to the privacy notice stays with the account, never taken from a file.
    const consent = (await readProfileById(profileId))?.consent;
    await writeProfileById(profileId, consent ? { ...plan.profile, consent } : plan.profile);
  } catch (error) {
    await Promise.allSettled([
      clearEvidenceFor(profileId),
      clearMaterialsFor(profileId),
      clearMocksFor(profileId),
      clearSsceMocksFor(profileId),
      clearAttemptsFor(profileId),
    ]);
    throw error;
  }
}

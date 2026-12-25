import { sql } from "drizzle-orm";
import { hasProgress, LEARNING_KINDS, type AccountHoldings, type RestorePlan } from "@/lib/domain/portable/restore-plan";
import type { ExportPayload } from "@/lib/domain/portable/payload";
import { accountForProfile } from "@/lib/server/auth";
import { getDb, inTransaction } from "@/lib/server/db/client";
import { storeMode } from "@/lib/server/db/config";
import { withSessionLock } from "@/lib/server/exams/session-lock";
import { appendEvidence, clearEvidenceFor, readEvidence } from "@/lib/server/evidence/store";
import { clearMaterialsFor, listMaterials, restoreMaterials, type StoredMaterial } from "@/lib/server/materials/store";
import { readProfileById, writeProfileById } from "@/lib/server/profile/store";
import { clearSsceMocksFor, listSsceMocks, saveSsceMock, type SsceMockSession } from "@/lib/server/ssce/mock-store";
import { clearAttemptsFor, listAttempts, saveAttempt } from "@/lib/server/teach-back/attempts";
import { clearMocksFor, listMocks, saveMock, type MockSession } from "@/lib/server/utme/mock-store";
import type { TeachBackAttempt } from "@/lib/domain/teach-back/types";
import type { VivaSession } from "@/lib/domain/viva/types";
import { clearVivaFor, listVivaSessions, restoreVivaSessions } from "@/lib/server/viva/store";
import { clearBoardsFor, listBoards, restoreBoards } from "@/lib/server/board/store";
import { toPublicSession, type HomeworkSession } from "@/lib/domain/homework/types";
import { myClasses } from "@/lib/server/classes/sitting";
import { withCopies } from "@/lib/server/school-cards/keep";
import { clearIgcsePapersFor, listIgcsePapers, saveIgcsePaper, type IgcsePaperSession } from "@/lib/server/igcse/paper-store";
import { clearHomeworkFor, listHomework, saveNewHomework } from "@/lib/server/homework/store";

/**
 * Reads everything one profile has in every store, and writes an import back into them. Profile ids are always
 * the caller's (from lib/server/auth): nothing in a file chooses where it is written.
 *
 * The student's own tutor API key is deliberately not read here, and nothing from the sign-in tables is.
 */
// Unchecked: the export is validated against the file schema before it is written, like an import.
export async function collectExport(profileId: string): Promise<Record<keyof ExportPayload, unknown>> {
  const [profile, evidence, materials, utme, ssce, teachBack, homework, account, viva, boards, classes, igcse] = await Promise.all([
    readProfileById(profileId),
    readEvidence(profileId),
    listMaterials(profileId),
    listMocks(profileId),
    listSsceMocks(profileId),
    listAttempts(profileId),
    listHomework(profileId),
    accountForProfile(profileId),
    listVivaSessions(profileId),
    listBoards(profileId),
    myClasses(profileId),
    listIgcsePapers(profileId),
  ]);
  return {
    profile: profile && (await withCopies(profileId, profile)),
    evidence,
    materials,
    // Homework goes without the private answers: the file is readable, and they are worked out again when needed.
    sessions: { "utme-mocks": utme, "ssce-mocks": ssce, "teach-back": teachBack, homework: homework.map(toPublicSession), "igcse-papers": igcse },
    account: account ? { kind: account.kind, signInName: account.signInName, createdAt: account.createdAt } : null,
    viva,
    boards,
    classes: classes.map(({ face, joinedAs, tests }) => ({
      name: face.name,
      teacher: face.teacher,
      school: face.school,
      joinedAs,
      tests: tests.flatMap((t) => (t.score ? [{ title: t.title, subject: t.subject, closedAt: t.closesAt, right: t.score.right, total: t.score.total }] : [])),
    })),
  };
}

export async function holdingsOf(profileId: string): Promise<AccountHoldings> {
  const [profile, events, materials, utme, ssce, teachBack, homework, viva, boards, igcse] = await Promise.all([
    readProfileById(profileId),
    readEvidence(profileId, { kinds: LEARNING_KINDS }),
    listMaterials(profileId),
    listMocks(profileId),
    listSsceMocks(profileId),
    listAttempts(profileId),
    listHomework(profileId),
    listVivaSessions(profileId),
    listBoards(profileId),
    listIgcsePapers(profileId),
  ]);
  return { profile, learningEvents: events.length, materials: materials.length, sessions: utme.length + ssce.length + teachBack.length + homework.length + viva.length + boards.length + igcse.length };
}

/** Rows per insert: Postgres allows 65,535 parameters in one statement and an event takes 5. */
const EVENT_CHUNK = 2_000;

/** Thrown when the account gained progress between the check and the restore (a second import, or answers). */
export class AccountNotEmptyError extends Error {
  constructor() {
    super("The account already has progress");
    this.name = "AccountNotEmptyError";
  }
}

async function writeAll(profileId: string, plan: RestorePlan): Promise<void> {
  for (let i = 0; i < plan.events.length; i += EVENT_CHUNK) await appendEvidence(profileId, plan.events.slice(i, i + EVENT_CHUNK));
  await restoreMaterials(profileId, plan.materials as StoredMaterial[]);
  for (const session of plan.sessions["utme-mocks"]) await saveMock(profileId, session as unknown as MockSession);
  for (const session of plan.sessions["ssce-mocks"]) await saveSsceMock(profileId, session as unknown as SsceMockSession);
  for (const session of plan.sessions["igcse-papers"]) await saveIgcsePaper(profileId, session as unknown as IgcsePaperSession);
  for (const attempt of plan.sessions["teach-back"]) await saveAttempt(profileId, attempt as unknown as TeachBackAttempt);
  await restoreVivaSessions(profileId, (plan.viva ?? []) as unknown as VivaSession[]);
  await restoreBoards(profileId, plan.boards ?? []);
  for (const session of plan.sessions.homework) await saveNewHomework(profileId, session as unknown as HomeworkSession);
  // The account's own agreement to the privacy notice stays with the account, never taken from a file.
  const consent = (await readProfileById(profileId))?.consent;
  await writeProfileById(profileId, consent ? { ...plan.profile, consent } : plan.profile);
}

const isEmpty = async (profileId: string) => !hasProgress(await holdingsOf(profileId));

/**
 * Carries out a restore plan into an account that must still be empty: checked again here, under a lock on the
 * account, so two imports sent together cannot both land.
 *
 * Database: everything is one transaction (every store's `getDb` joins it), so a failure part-way leaves nothing
 * behind, and an advisory lock on the profile id serialises imports across servers. File: one server, so an
 * in-process lock; everything except the profile is written first and the profile last, and on a failure the other
 * stores are cleared (they were empty before) so the student can simply try again.
 */
export async function applyRestore(profileId: string, plan: RestorePlan): Promise<void> {
  if (storeMode() === "db") {
    await inTransaction(async () => {
      await (await getDb()).execute(sql`select pg_advisory_xact_lock(hashtext(${`import:${profileId}`}))`);
      if (!(await isEmpty(profileId))) throw new AccountNotEmptyError();
      await writeAll(profileId, plan);
    });
    return;
  }
  await withSessionLock(`import:${profileId}`, async () => {
    if (!(await isEmpty(profileId))) throw new AccountNotEmptyError();
    try {
      await writeAll(profileId, plan);
    } catch (error) {
      await Promise.allSettled([
        clearEvidenceFor(profileId),
        clearMaterialsFor(profileId),
        clearMocksFor(profileId),
        clearSsceMocksFor(profileId),
        clearIgcsePapersFor(profileId),
        clearAttemptsFor(profileId),
        clearVivaFor(profileId),
        clearBoardsFor(profileId),
        clearHomeworkFor(profileId),
      ]);
      throw error;
    }
  });
}

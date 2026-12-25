import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, lte, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { Notice, NoticeAudience } from "@/lib/domain/notices/types";
import type { DayMark, Register } from "@/lib/domain/school-days/types";
import type { CardNotes, CardRow, Marks, ReportCard, ResultScheme, ResultSheet, ScoreRow } from "@/lib/domain/school-results/types";
import { getDb } from "@/lib/server/db/client";
import { schoolNoticeReads, schoolNotices, schoolRegisters, schoolReportCards, schoolResultSheets, schoolScores, schoolStudents } from "@/lib/server/db/schema";

/** Results, registers and notices: part of `forSchool(id)` (repo.ts), where the rules for every method are. */
const iso = (value: string) => new Date(value).toISOString();
const isoOr = (value: string | null) => (value === null ? null : iso(value));
const toSheet = (r: typeof schoolResultSheets.$inferSelect) => ({ ...r, approvedAt: isoOr(r.approvedAt), publishedAt: isoOr(r.publishedAt), createdAt: iso(r.createdAt) }) as ResultSheet;
const toScore = ({ sheetId, subjectKey, studentId, marks, updatedAt }: typeof schoolScores.$inferSelect) => ({ sheetId, subjectKey, studentId, marks, updatedAt: iso(updatedAt) }) as ScoreRow;
const toCard = ({ sheetId, studentId, notes, card }: typeof schoolReportCards.$inferSelect) => ({ sheetId, studentId, notes, card }) as CardRow;
const toRegister = (r: typeof schoolRegisters.$inferSelect) => ({ ...r, takenAt: iso(r.takenAt) }) as Register;
const toNotice = (r: typeof schoolNotices.$inferSelect) => ({ ...r, createdAt: iso(r.createdAt), withdrawnAt: isoOr(r.withdrawnAt) }) as Notice;

export type SheetPatch = Partial<Pick<ResultSheet, "scheme" | "status" | "handedIn" | "nextTermStarts" | "approvedAt" | "approvedBy" | "publishedAt">>;

export function recordsOf(schoolId: string) {
  const mine = (table: PgTable & { schoolId: PgColumn }, ...rest: Array<SQL | undefined>) => and(eq(table.schoolId, schoolId), ...rest);

  return {
    /* ---- results */
    /** Opens a class's sheet for a term, or gives the one already open: two people opening it at once get the same. */
    openSheet: async (input: { classId: string; year: string; term: number; scheme: ResultScheme }): Promise<ResultSheet> => {
      const db = await getDb();
      await db.insert(schoolResultSheets).values({ id: crypto.randomUUID(), schoolId, ...input }).onConflictDoNothing();
      const [row] = await db.select().from(schoolResultSheets).where(mine(schoolResultSheets, eq(schoolResultSheets.classId, input.classId), eq(schoolResultSheets.year, input.year), eq(schoolResultSheets.term, input.term)));
      return toSheet(row!);
    },
    sheets: async (options: { classId?: string; year?: string; term?: number } = {}): Promise<ResultSheet[]> =>
      (
        await (await getDb())
          .select()
          .from(schoolResultSheets)
          .where(
            mine(
              schoolResultSheets,
              options.classId ? eq(schoolResultSheets.classId, options.classId) : undefined,
              options.year ? eq(schoolResultSheets.year, options.year) : undefined,
              options.term !== undefined ? eq(schoolResultSheets.term, options.term) : undefined,
            ),
          )
          .orderBy(desc(schoolResultSheets.year), desc(schoolResultSheets.term))
      ).map(toSheet),
    /** `lock`: hold it until the transaction ends. Everything that writes marks, hands in, approves or publishes takes the lock first, so nothing slips in after the door closed. */
    sheetById: async (id: string, options: { lock?: boolean } = {}): Promise<ResultSheet | null> => {
      const query = (await getDb()).select().from(schoolResultSheets).where(mine(schoolResultSheets, eq(schoolResultSheets.id, id)));
      const [row] = options.lock ? await query.for("update") : await query;
      return row ? toSheet(row) : null;
    },
    changeSheet: async (id: string, patch: SheetPatch): Promise<boolean> =>
      (await (await getDb()).update(schoolResultSheets).set(patch).where(mine(schoolResultSheets, eq(schoolResultSheets.id, id))).returning({ id: schoolResultSheets.id })).length > 0,
    scores: async (options: { sheetIds: string[]; subjectKey?: string }): Promise<ScoreRow[]> =>
      options.sheetIds.length === 0
        ? []
        : (
            await (await getDb())
              .select()
              .from(schoolScores)
              .where(mine(schoolScores, inArray(schoolScores.sheetId, options.sheetIds), options.subjectKey ? eq(schoolScores.subjectKey, options.subjectKey) : undefined))
          ).map(toScore),
    /** Writes the marks given and leaves a student's other columns as they are, so two columns typed at once both stay. */
    putScores: async (sheetId: string, subjectKey: string, rows: ReadonlyArray<{ studentId: string; marks: Marks }>): Promise<void> => {
      if (rows.length === 0) return;
      await (await getDb())
        .insert(schoolScores)
        .values(rows.map((r) => ({ schoolId, sheetId, subjectKey, ...r })))
        .onConflictDoUpdate({
          target: [schoolScores.sheetId, schoolScores.subjectKey, schoolScores.studentId],
          set: { marks: sql`${schoolScores.marks} || excluded.marks`, updatedAt: sql`now()` },
          setWhere: eq(schoolScores.schoolId, schoolId),
        });
    },
    cards: async (sheetId: string): Promise<CardRow[]> => (await (await getDb()).select().from(schoolReportCards).where(mine(schoolReportCards, eq(schoolReportCards.sheetId, sheetId)))).map(toCard),
    /** Merges what is given into what is already written about each student. */
    putNotes: async (sheetId: string, rows: ReadonlyArray<{ studentId: string; notes: CardNotes }>): Promise<void> => {
      if (rows.length === 0) return;
      await (await getDb())
        .insert(schoolReportCards)
        .values(rows.map((r) => ({ schoolId, sheetId, ...r })))
        .onConflictDoUpdate({
          target: [schoolReportCards.sheetId, schoolReportCards.studentId],
          set: { notes: sql`${schoolReportCards.notes} || excluded.notes` },
          setWhere: eq(schoolReportCards.schoolId, schoolId),
        });
    },
    putCards: async (sheetId: string, rows: ReadonlyArray<{ studentId: string; card: ReportCard }>): Promise<void> => {
      if (rows.length === 0) return;
      await (await getDb())
        .insert(schoolReportCards)
        .values(rows.map((r) => ({ schoolId, sheetId, ...r })))
        .onConflictDoUpdate({ target: [schoolReportCards.sheetId, schoolReportCards.studentId], set: { card: sql`excluded.card` }, setWhere: eq(schoolReportCards.schoolId, schoolId) });
    },

    /* ---- the register */
    registers: async (options: { classId?: string; from: string; to: string }): Promise<Register[]> =>
      (
        await (await getDb())
          .select()
          .from(schoolRegisters)
          .where(mine(schoolRegisters, gte(schoolRegisters.day, options.from), lte(schoolRegisters.day, options.to), options.classId ? eq(schoolRegisters.classId, options.classId) : undefined))
          .orderBy(asc(schoolRegisters.day))
      ).map(toRegister),
    /** Every register one student's name is on: they may have changed class in the middle of a term. */
    registersOf: async (studentId: string, options: { from: string; to: string }): Promise<Register[]> =>
      (
        await (await getDb())
          .select()
          .from(schoolRegisters)
          .where(mine(schoolRegisters, gte(schoolRegisters.day, options.from), lte(schoolRegisters.day, options.to), sql`jsonb_exists(${schoolRegisters.marks}, ${studentId})`))
          .orderBy(asc(schoolRegisters.day))
      ).map(toRegister),
    putRegister: async (input: { classId: string; day: string; marks: Record<string, DayMark>; takenBy: string }): Promise<void> => {
      await (await getDb())
        .insert(schoolRegisters)
        .values({ schoolId, ...input })
        .onConflictDoUpdate({ target: [schoolRegisters.classId, schoolRegisters.day], set: { marks: input.marks, takenBy: input.takenBy, takenAt: sql`now()` }, setWhere: eq(schoolRegisters.schoolId, schoolId) });
    },

    /* ---- notices */
    notices: async (options: { withdrawn?: boolean; limit?: number } = {}): Promise<Notice[]> =>
      (
        await (await getDb())
          .select()
          .from(schoolNotices)
          .where(mine(schoolNotices, options.withdrawn ? undefined : isNull(schoolNotices.withdrawnAt)))
          .orderBy(desc(schoolNotices.createdAt))
          .limit(options.limit ?? 100)
      ).map(toNotice),
    addNotice: async (input: { title: string; body: string; audience: NoticeAudience; byName: string }): Promise<Notice> => {
      const [row] = await (await getDb()).insert(schoolNotices).values({ id: crypto.randomUUID(), schoolId, ...input }).returning();
      return toNotice(row!);
    },
    withdrawNotice: async (id: string, now = new Date()): Promise<boolean> =>
      (await (await getDb()).update(schoolNotices).set({ withdrawnAt: now.toISOString() }).where(mine(schoolNotices, eq(schoolNotices.id, id), isNull(schoolNotices.withdrawnAt))).returning({ id: schoolNotices.id })).length > 0,
    /** Notice id -> how many people opened it. Never who. */
    noticeReads: async (): Promise<Map<string, number>> => {
      const rows = await (await getDb()).select({ id: schoolNoticeReads.noticeId, n: count() }).from(schoolNoticeReads).where(mine(schoolNoticeReads)).groupBy(schoolNoticeReads.noticeId);
      return new Map(rows.map((r) => [r.id, r.n]));
    },
    /** Which of the school's notices this person has opened. */
    readBy: async (profileId: string): Promise<Set<string>> =>
      new Set((await (await getDb()).select({ id: schoolNoticeReads.noticeId }).from(schoolNoticeReads).where(mine(schoolNoticeReads, eq(schoolNoticeReads.profileId, profileId)))).map((r) => r.id)),
    markRead: async (noticeId: string, profileId: string): Promise<void> => {
      await (await getDb()).insert(schoolNoticeReads).values({ schoolId, noticeId, profileId }).onConflictDoNothing();
    },
  };
}

/* ------------------------------------------------ across schools: only for the student, and a parent already let in by parentAccess */

/** Every card published about this student, newest first, at whichever school has them on its list. */
export async function publishedCardsOf(profileId: string): Promise<Array<{ schoolId: string; sheetId: string; studentId: string; card: ReportCard }>> {
  const rows = await (await getDb())
    .select({ schoolId: schoolReportCards.schoolId, sheetId: schoolReportCards.sheetId, studentId: schoolReportCards.studentId, card: schoolReportCards.card, year: schoolResultSheets.year, term: schoolResultSheets.term })
    .from(schoolReportCards)
    .innerJoin(schoolStudents, eq(schoolStudents.id, schoolReportCards.studentId))
    .innerJoin(schoolResultSheets, eq(schoolResultSheets.id, schoolReportCards.sheetId))
    .where(and(eq(schoolStudents.profileId, profileId), isNotNull(schoolReportCards.card), eq(schoolResultSheets.status, "published")))
    .orderBy(desc(schoolResultSheets.year), desc(schoolResultSheets.term));
  return rows.map(({ schoolId, sheetId, studentId, card }) => ({ schoolId, sheetId, studentId, card: card as ReportCard }));
}

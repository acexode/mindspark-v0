import "server-only";
import { getCountry } from "@/lib/content/countries";
import { inListOrder } from "@/lib/domain/school-cards/broadsheet";
import type { CardFace } from "@/lib/domain/school-cards/types";
import type { ReportCard, ResultSheet } from "@/lib/domain/school-results/types";
import type { School } from "@/lib/domain/schools/types";
import type { SchoolRepo } from "@/lib/server/schools/repo";
import { classNameIn } from "@/lib/server/schools/view";

export interface ToPrint {
  sheet: ResultSheet;
  className: string;
  termName: string;
  face: CardFace;
  /** In the order of the class list. Empty until the results are published. */
  cards: Array<{ studentId: string; card: ReportCard }>;
}

/** A class's finished cards for the school's own printer, or null when this school has no such sheet. The caller has asked `requireSchool`. */
export async function toPrint({ school, repo }: { school: School; repo: SchoolRepo }, sheetId: string): Promise<ToPrint | null> {
  const sheet = await repo.sheetById(sheetId);
  if (!sheet) return null;
  const [klass, rows] = await Promise.all([repo.classById(sheet.classId), sheet.status === "published" ? repo.cards(sheet.id) : []]);
  const cards = inListOrder(rows.flatMap(({ studentId, card }) => (card ? [{ studentId, card }] : [])));
  const { timeZone, terms } = getCountry(school.country);
  return {
    sheet,
    className: cards[0]?.card.className ?? (klass ? classNameIn(school, klass) : ""),
    termName: cards[0]?.card.termName ?? terms[sheet.term] ?? "",
    face: { logo: school.logo, timeZone, termNames: terms },
    cards,
  };
}

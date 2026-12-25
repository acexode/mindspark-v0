import type { ReportCard } from "@/lib/domain/school-results/types";

/**
 * A copy of a published card in the student's own profile (`termResults.fromSchool`), made when a school lets go of their
 * account, so the results they earned go with them. While they are on the school's list the school's own card is read instead.
 */
export interface KeptCard {
  schoolId: string;
  sheetId: string;
  card: ReportCard;
  keptAt: string;
  /** It came in a file (Profile, Your data), which anyone can change, so Mindspark can't vouch for it. Only the student sees it. */
  broughtIn?: true;
}

/** What a school looks like on paper today. The words on the card are those of the day it was published. */
export interface CardFace {
  logo: string | null;
  timeZone: string;
  /** The country's names for the terms, in order. */
  termNames: string[];
}

export interface MyCard {
  schoolId: string;
  sheetId: string;
  card: ReportCard;
  broughtIn: boolean;
}

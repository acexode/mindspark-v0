import type { Passage } from "@/lib/content/schema";
import type { PublicPaperQuestion } from "@/lib/server/utme/bank";

/** A class test's questions have no syllabus line and no passage. */
export type ExamQuestion = Pick<PublicPaperQuestion, "id" | "stem" | "options" | "media"> & Partial<Pick<PublicPaperQuestion, "passageId" | "lineTitle">>;

export interface ExamSection {
  subjectId: string;
  name: string;
  accent: string;
  questions: ExamQuestion[];
  passages: Record<string, Passage>;
}

export interface Cursor {
  section: number;
  index: number;
}

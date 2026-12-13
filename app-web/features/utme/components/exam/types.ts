import type { Passage } from "@/lib/content/schema";
import type { PublicPaperQuestion } from "@/lib/server/utme/bank";

export interface ExamSection {
  subjectId: string;
  name: string;
  accent: string;
  questions: PublicPaperQuestion[];
  passages: Record<string, Passage>;
}

export interface Cursor {
  section: number;
  index: number;
}

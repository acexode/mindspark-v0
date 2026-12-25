import type { PartMarks, PartTicks } from "@/lib/domain/igcse/types";
import { createMockStore } from "@/lib/server/exams/mock-store";
import type { StoredMock } from "@/lib/server/exams/mock-repo";

export { GRACE_MS } from "@/lib/server/exams/mock-store";

/** One written paper: built for a student, answered on screen or by hand, marked, then ticked. In .dev-data/igcse-papers/. */
export interface IgcsePaperSession extends StoredMock {
  /** "print": to be written by hand with no clock here. Its deadline is already past, so it never counts as running. */
  kind: "timed" | "print";
  subjectId: string;
  /** The exam file's paper id. */
  paperId: string;
  questionIds: string[];
  /** Marks on this paper: about 100, fewer when there were too few questions. */
  outOf: number;
  minutes: number;
  short: boolean;
  startedAt: string;
  /** Keyed by answer box (`boxKey`). */
  answers: Record<string, string>;
  /** Question ids to come back to. */
  flagged: string[];
  secondsUsed?: number;
  /** From handing in on: what the computer decided, kept as it was decided. */
  marks?: PartMarks;
  ticks?: PartTicks;
  /** Questions already counted as course practice, once each. */
  counted?: string[];
  /** The student has said the marking is done. */
  finished?: boolean;
  /** A printed paper's mark scheme has been opened: its answers can no longer be typed in for marks here. */
  schemeOpenedAt?: string;
}

const store = createMockStore<IgcsePaperSession>("igcse-papers");
export const { getMock: getIgcsePaper, activeMock: activeIgcsePaper, listMocks: listIgcsePapers, saveMock: saveIgcsePaper, updateMockWith: updateIgcsePaperWith, clearMocksFor: clearIgcsePapersFor } = store;

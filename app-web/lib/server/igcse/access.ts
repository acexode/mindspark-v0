import "server-only";
import { examAccess, igcseEligible, type ExamAccess } from "@/lib/server/exams/access";

export type IgcseAccess = ExamAccess;

/** Every IGCSE page and action asks here first: a student in an IGCSE class, with an account. */
export function igcseAccess(): Promise<IgcseAccess> {
  return examAccess({ notEligible: "IGCSE papers are for students taking a Cambridge IGCSE course.", noAccount: "Create an account to practise IGCSE papers." }, igcseEligible);
}

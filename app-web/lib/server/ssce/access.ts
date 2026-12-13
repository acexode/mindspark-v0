import "server-only";
import { examAccess, examPrepEligible, type ExamAccess } from "@/lib/server/exams/access";

export type SsceAccess = ExamAccess;

/** Same students as UTME prep: SS2 and SS3. */
export const ssceEligible = examPrepEligible;

/** Every SSCE page, route and action asks here first. */
export function ssceAccess(): Promise<SsceAccess> {
  return examAccess({ notEligible: "WAEC and NECO prep is for SS2 and SS3 students.", noAccount: "Create an account to start WAEC and NECO prep." });
}

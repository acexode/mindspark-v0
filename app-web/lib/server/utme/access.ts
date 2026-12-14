import "server-only";
import { examAccess, examPrepEligible, type ExamAccess } from "@/lib/server/exams/access";

export type UtmeAccess = ExamAccess;

/** Pure eligibility, shared by the nav and the access check. */
export const utmeEligible = examPrepEligible;

/** Every UTME page, route and action asks here first. */
export function utmeAccess(): Promise<UtmeAccess> {
  return examAccess({ notEligible: "UTME prep is for SS2 and SS3 students.", noAccount: "Create an account to start UTME prep." });
}

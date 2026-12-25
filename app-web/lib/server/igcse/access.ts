import "server-only";
import { isIgcse } from "@/lib/domain/student/curriculum";
import type { StudentProfile } from "@/lib/domain/student/types";

/** Who gets the IGCSE exam pages: anyone at school who follows Cambridge IGCSE, in either year. */
export function igcseEligible(profile: Pick<StudentProfile, "educationLevel" | "classLevel">): boolean {
  return profile.educationLevel === "secondary" && isIgcse(profile);
}

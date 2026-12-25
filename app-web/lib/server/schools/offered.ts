import "server-only";
import { usuallyTaken } from "@/lib/content/class-visibility";
import type { Country } from "@/lib/content/country-schema";
import { getSubjects } from "@/lib/content/loader";
import type { OfferedSubject } from "@/lib/domain/schools/subjects";
import { testSubject } from "@/lib/server/classes/bank";

/** Mindspark's own subjects that a school in this country can teach, with the class levels each has enough lessons and questions for. */
export function offeredSubjects(country: Pick<Country, "classes">): OfferedSubject[] {
  return getSubjects("secondary")
    .map((s) => ({ subjectId: s.id, name: s.name, levels: country.classes.map((c) => c.id).filter((level) => usuallyTaken(s, level) && testSubject(s.id, level)) }))
    .filter((s) => s.levels.length > 0);
}

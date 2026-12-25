import "server-only";
import { getCountry } from "@/lib/content/countries";
import { inSchoolOrder, schoolClassName } from "@/lib/domain/schools/names";
import type { School, SchoolClass } from "@/lib/domain/schools/types";
import type { SchoolRepo } from "./repo";

export type NamedClass = SchoolClass & { name: string };

/** What the country calls this class: "SS2 Gold". */
export function classNameIn(school: Pick<School, "country">, c: Pick<SchoolClass, "level" | "arm">): string {
  return schoolClassName(getCountry(school.country).classes.find((l) => l.id === c.level)?.name ?? c.level, c.arm);
}

/** The school's classes in its own order, with the names people read. */
export async function namedClasses(school: Pick<School, "country">, repo: SchoolRepo): Promise<NamedClass[]> {
  const levels = getCountry(school.country).classes.map((c) => c.id);
  return inSchoolOrder(await repo.classes(), levels).map((c) => ({ ...c, name: classNameIn(school, c) }));
}

export const subjectNamesOf = (school: Pick<School, "subjects">) => new Map(school.subjects.map((s) => [s.key, s.name]));

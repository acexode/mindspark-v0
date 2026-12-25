import "server-only";
import { getCountry } from "@/lib/content/countries";
import type { SubjectRow } from "@/lib/domain/schools/subjects";
import type { SchoolPass } from "./access";
import { offeredSubjects } from "./offered";
import { namedClasses } from "./view";

/** The subjects table: the school's own subjects and every one of ours it could add, against the levels it has classes at. */
export async function subjectRows({ school, repo }: SchoolPass): Promise<{ rows: SubjectRow[]; levels: Array<{ id: string; name: string }>; suggestions: string[] }> {
  const country = getCountry(school.country);
  const offered = offeredSubjects(country);
  const [classes, teaching] = await Promise.all([namedClasses(school, repo), repo.teaching()]);
  const levels = country.classes.filter((l) => classes.some((c) => c.level === l.id)).map(({ id, name }) => ({ id, name }));
  const cellsOf = (key: string): SubjectRow["cells"] =>
    Object.fromEntries(
      levels.map((l) => {
        const at = classes.filter((c) => c.level === l.id);
        const taking = at.filter((c) => teaching.some((t) => t.classId === c.id && t.subjectKey === key)).length;
        return [l.id, taking === 0 ? "none" : taking === at.length ? "all" : "some"];
      }),
    );
  const lessonsOf = (subjectId?: string) => offered.find((o) => o.subjectId === subjectId)?.levels ?? [];
  const ours = offered.map((o): SubjectRow => {
    const kept = school.subjects.find((s) => s.subjectId === o.subjectId);
    return { subjectId: o.subjectId, ...(kept ? { key: kept.key } : {}), name: kept?.name ?? o.name, taught: Boolean(kept), cells: kept ? cellsOf(kept.key) : {}, lessons: o.levels };
  });
  const typed = school.subjects.filter((s) => lessonsOf(s.subjectId).length === 0).map((s): SubjectRow => ({ key: s.key, name: s.name, taught: true, cells: cellsOf(s.key), lessons: [] }));
  return { rows: [...ours, ...typed], levels, suggestions: country.otherSubjects };
}

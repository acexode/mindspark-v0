import Link from "next/link";
import { CaretRight } from "@phosphor-icons/react/dist/ssr";
import { plural } from "@/lib/domain/classes/labels";
import { teacherResults } from "@/lib/server/school-results/view";

/** On a teacher's home: what is left to hand in this term. Nothing at all when nothing is. */
export async function ResultsLine({ adultId }: { adultId: string }) {
  const lines = (await teacherResults(adultId)).flatMap((r) => {
    const left = [...r.marks, ...r.late].filter((m) => !m.handedIn && !m.closed && m.students > 0);
    return left.length > 0 ? [{ id: r.schoolId, term: r.term, left: left.length, names: [...new Set(left.map((m) => `${m.name}, ${m.className}`))] }] : [];
  });
  if (lines.length === 0) return null;
  return (
    <ul className="sch-todo" aria-label="Results">
      {lines.map((l) => (
        <li key={l.id}>
          <Link href="/teach/results">
            <span>
              <b>
                {plural(l.left, "subject")} to hand in for {l.term}
              </b>
              <span>
                {l.names.slice(0, 3).join("; ")}
                {l.names.length > 3 && ` and ${l.names.length - 3} more`}
              </span>
            </span>
            <span className="sch-todo__go">
              Enter marks <CaretRight size={14} weight="bold" aria-hidden />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

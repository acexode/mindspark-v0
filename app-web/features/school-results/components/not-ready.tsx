import Link from "next/link";
import type { NotReady } from "@/lib/server/school-results/sheets";

const WHY = {
  "no-scheme": { title: "First, say how the school marks", text: "Set the tests and the exam, what each is out of, and the grades. What most schools use is filled in for you, so it takes a minute.", tab: "results", go: "Set how we mark" },
  "no-calendar": { title: "First, set the term's dates", text: "Results belong to a term. Say which one it is now, and its first and last day.", tab: "calendar", go: "Set the dates" },
} as const;

/** Why there are no results to work on yet. An administrator can put it right from here; a teacher is told who can. */
export function NotReadyYet({ why, schoolId, admin }: { why: NotReady; schoolId?: string; admin: boolean }) {
  const { title, text, tab, go } = WHY[why];
  return (
    <div className="tch-empty">
      <h2>{admin ? title : "Results can't be entered yet"}</h2>
      <p>{admin ? text : why === "no-scheme" ? "An administrator first says how the school marks: the tests, the exam and the grades. Your classes appear here as soon as that's done." : "An administrator first sets the term's dates. Your classes appear here as soon as that's done."}</p>
      {admin && (
        <Link className="btn btn--primary" href={`/school/${schoolId}/settings?tab=${tab}`}>
          {go}
        </Link>
      )}
    </div>
  );
}

import Link from "next/link";
import { BackLink } from "@/features/school-lists/components/back-link";
import { getCountry } from "@/lib/content/countries";
import { plural } from "@/lib/domain/classes/labels";
import { STAGE_WORDS } from "@/lib/domain/school-results/progress";
import { dayIn } from "@/lib/domain/school-results/words";
import type { SheetPass } from "@/lib/server/school-results/access";
import { notesStudents, sheetView, type SheetView } from "@/lib/server/school-results/sheet-view";
import { StudentNotes } from "../notes/student-notes";
import { ClassTable } from "./class-table";
import { ApproveButton, OpenAgainButton, PublishButton } from "./decide";
import { SubjectProgressTable } from "./subject-progress";

const TABS = { subjects: "Subjects", class: "Whole class", comments: "Comments" } as const;
type Tab = keyof typeof TABS;

interface Props {
  pass: SheetPass;
  asked: string | undefined;
  /** An administrator approves and publishes; the class teacher rates and comments. */
  mode: "class" | "head";
  /** This page's own address. */
  at: string;
  back: { href: string; words: string };
  className: string;
}

/** A class's results for a term: every subject, everybody's totals, and what is said about each student. */
export async function SheetPage({ pass, asked, mode, at, back, className }: Props) {
  const view = await sheetView(pass);
  const published = view.stage === "published";
  // Comments are on the cards once published, so there is nothing left to write.
  const tabs = (Object.keys(TABS) as Tab[]).filter((t) => !(published && t === "comments"));
  const tab = tabs.find((t) => t === asked) ?? (published ? "class" : "subjects");
  const students = tab === "comments" ? notesStudents(view, mode).filter((s) => s.average !== null || !["approved"].includes(view.stage)) : [];
  return (
    <section className={className}>
      <BackLink href={back.href}>{back.words}</BackLink>
      <header className="tch-head">
        <div>
          <p className="tch-tag" data-state={published ? "closed" : view.stage === "approved" || view.stage === "ready" ? "open" : "draft"}>
            {STAGE_WORDS[view.stage]}
          </p>
          <h1>{view.className}</h1>
          <p>
            {view.term}. {where(view, mode)}
          </p>
        </div>
        {mode === "head" && <Actions view={view} at={at} />}
      </header>
      <nav className="tch-tabs" aria-label="These results">
        {tabs.map((t) => (
          <Link key={t} href={`${at}?tab=${t}`} aria-current={t === tab ? "page" : undefined} scroll={false}>
            {TABS[t]}
          </Link>
        ))}
      </nav>
      {tab === "subjects" && <SubjectProgressTable sheetId={view.sheetId} subjects={view.progress} students={view.students.length} marksAt={mode === "head" ? `${at}/marks` : at} open={pass.sheet.status === "open"} dayWords={dayIn(getCountry(pass.school.country).timeZone)} />}
      {tab === "class" &&
        (view.marked === 0 ? (
          <p className="sch-none">Nobody has a mark yet. Totals appear here as teachers type them in.</p>
        ) : (
          <>
            {published && mode === "head" && <p className="res-note">A mark is wrong? Choose the student to correct it. The card keeps the old mark, the new one and the date.</p>}
            {!published && <p className="res-note">As the marks stand now. A subject counts only once every part has a mark, so these can still move.</p>}
            <ClassTable subjects={view.subjects} rows={view.students} places={view.places} hrefOf={published && mode === "head" ? (id) => `${at}/correct?student=${id}` : undefined} />
          </>
        ))}
      {tab === "comments" && (students.length === 0 ? <p className="sch-none">Nobody is on this class&apos;s list yet.</p> : <StudentNotes sheetId={view.sheetId} mode={mode} ratings={view.ratings} ratingGroups={view.ratingGroups} bands={view.bands} students={students} closed={pass.sheet.status === "open" ? null : "These results have been approved. An administrator can open them again."} />)}
    </section>
  );
}

function where(view: SheetView, mode: Props["mode"]): string {
  const handed = view.progress.filter((p) => p.handedIn).length;
  switch (view.stage) {
    case "published":
      return `Published ${view.publishedOn}: ${plural(view.students.length, "report card")}.`;
    case "approved":
      return `Approved ${view.approved?.on}${view.approved?.by ? ` by ${view.approved.by}` : ""}. Students and parents see nothing until it is published.`;
    case "empty":
      return "Nobody has entered a mark yet.";
    default:
      return `${handed} of ${view.progress.length} subjects handed in.${mode === "head" && view.waitingFor ? ` ${view.waitingFor}` : ""}`;
  }
}

function Actions({ view, at }: { view: SheetView; at: string }) {
  if (view.stage === "published") {
    return (
      <div className="tch-actions">
        <Link className="btn btn--secondary" href={`${at}/broadsheet`}>
          Broadsheet
        </Link>
        <Link className="btn btn--primary" href={`${at}/print`}>
          Print report cards
        </Link>
      </div>
    );
  }
  if (view.stage === "approved") {
    return (
      <div className="tch-actions">
        <OpenAgainButton sheetId={view.sheetId} />
        <PublishButton sheetId={view.sheetId} className={view.className} cards={view.marked} noAttendance={view.noAttendance} />
      </div>
    );
  }
  return view.waitingFor ? null : <ApproveButton sheetId={view.sheetId} className={view.className} leaveOff={view.leaveOff} noComment={view.noComment} noResult={view.noResult} nextTermStarts={view.nextTermStarts} />;
}

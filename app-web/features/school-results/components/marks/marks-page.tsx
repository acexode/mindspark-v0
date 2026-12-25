import { notFound } from "next/navigation";
import { ConfirmButton } from "@/features/classes/components/teacher/confirm-button";
import { BackLink } from "@/features/school-lists/components/back-link";
import { partsWords } from "@/lib/domain/school-results/scheme";
import type { SheetPass } from "@/lib/server/school-results/access";
import { marksView } from "@/lib/server/school-results/sheet-view";
import { giveBackSubject } from "../../server/results-actions";
import { Leftovers } from "./leftovers";
import { MarksRead, MarksTable } from "./marks-table";

/** One subject's marks for one class. The same page for its teacher and for an administrator; only the way back differs. */
export async function MarksPage({ pass, subjectKey, back, className }: { pass: SheetPass; subjectKey: string; back: { href: string; words: string }; className: string }) {
  const view = await marksView(pass, subjectKey);
  if (!view) notFound();
  const { parts, bands, lines, marks } = view;
  const about = { sheetId: pass.sheet.id, subjectKey, staffId: pass.staff.id };
  return (
    <section className={className}>
      <BackLink href={back.href}>{back.words}</BackLink>
      <header className="tch-head">
        <div>
          <h1>
            {view.subject}, {pass.className}
          </h1>
          <p>{view.term}</p>
        </div>
        {view.canGiveBack && (
          <ConfirmButton action={giveBackSubject.bind(null, pass.sheet.id, subjectKey)} className="btn btn--secondary" title={`Give ${view.subject} back?`} body={<p>The marks can be changed again, and it has to be handed in once more before the results are approved. No mark is lost.</p>} confirm="Give it back">
            Give back
          </ConfirmButton>
        )}
      </header>
      {lines.length === 0 ? (
        <div className="tch-empty">
          <h2>Nobody is on the class list yet</h2>
          <p>Your school&apos;s administrator adds the students. Their names appear here as soon as that&apos;s done.</p>
        </div>
      ) : view.closed ? (
        <>
          <p className="res-note">
            {view.closed}
            {view.handedIn && ` Handed in ${view.handedIn}.`}
          </p>
          <Leftovers {...about} parts={parts} lines={lines} marks={marks} />
          <MarksRead parts={parts} bands={bands} lines={lines} marks={marks} />
        </>
      ) : (
        <>
          <details className="sch-more res-how">
            <summary>
              {partsWords(parts)}
              <span>How to fill this in quickly</span>
            </summary>
            <ul>
              <li>Press Enter to go down to the next student. The arrow keys move too, and Esc puts a mark back.</li>
              <li>Copy a column of marks in Excel, click the first cell here and paste. If you copy the names with the marks, each mark goes to its own student, whatever the order.</li>
              <li>Type Abs for a student who was absent. It counts as 0.</li>
              <li>Leave the whole row empty for a student who doesn&apos;t take the subject.</li>
            </ul>
          </details>
          <MarksTable {...about} subject={view.subject} className={pass.className} parts={parts} bands={bands} lines={lines} marks={marks} canUseTests={view.canUseTests} />
        </>
      )}
    </section>
  );
}

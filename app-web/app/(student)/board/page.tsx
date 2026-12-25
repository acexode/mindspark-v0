import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { BoardShelf, type ShelfBoard } from "@/features/board/components/board-shelf";
import { newBoard } from "@/features/board/server/board-actions";
import { getConstruction, getConstructionsForSubject } from "@/lib/content/constructions";
import { subjectSuits } from "@/lib/content/curriculum-fit";
import { getQuestionById, getSubjects, idSlug } from "@/lib/content/loader";
import { readConstructions } from "@/lib/domain/board/constructions";
import { miniature } from "@/lib/domain/board/miniature";
import { PAPERS, type Board, type Paper } from "@/lib/domain/board/types";
import { boardAccess } from "@/lib/server/board/access";
import { readingsFor } from "@/lib/server/board/curves";
import { listBoards, MAX_BOARDS } from "@/lib/server/board/store";
import { listHomework } from "@/lib/server/homework/store";

export const metadata: Metadata = { title: "Board" };

const PAPER_WORDS: Record<Paper, { name: string; use: string }> = {
  plain: { name: "Plain", use: "Diagrams and ideas" },
  lined: { name: "Lined", use: "Working and notes" },
  squared: { name: "Squared", use: "Shapes and geometry" },
  graph: { name: "Graph", use: "Curves and data" },
};

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Africa/Lagos" });
const shelf = (b: Board, title = b.title): ShelfBoard => ({ id: b.id, title, when: day.format(new Date(b.updatedAt)), doc: miniature(b.doc), readings: readingsFor(b.doc) });

export default async function BoardsPage({ searchParams }: { searchParams: Promise<{ full?: string }> }) {
  const access = await boardAccess();
  if (!access.ok) redirect("/onboarding");
  const { full } = await searchParams;
  const all = await listBoards(access.profileId);
  const mine = all.filter((b) => !b.link);
  const sketches = all.filter((b) => b.link && b.link.kind !== "construction");
  // A homework question is the student's own, so its words come from their session.
  const homework = sketches.some((b) => b.link?.kind === "homework") ? await listHomework(access.profileId) : [];
  const homeworkText = new Map(homework.flatMap((s) => s.items.map((i) => [`${s.id}:${i.id}`, i.text] as const)));
  const isFull = mine.length >= MAX_BOARDS;

  const taught = access.profile.educationLevel === "secondary" ? getSubjects().filter((s) => subjectSuits(s, access.profile) && getConstructionsForSubject(s.id).length > 0) : [];
  const records = readConstructions(access.profile.constructions);
  const finished = Object.entries(records).filter(([id, r]) => r.doneOn && getConstruction(id)).length;

  return (
    <section className="page bd-home">
      <header className="bd-home__head">
        <h1>Think it out on paper.</h1>
        <p>Draw, plot a graph, or construct with ruler and compasses. Everything saves by itself.</p>
      </header>

      <form action={newBoard} className="bd-start" aria-label="Start a new board">
        {PAPERS.map((p) => (
          <button key={p} type="submit" name="paper" value={p} className="bd-start__sheet" disabled={isFull}>
            <span className="bd-start__paper" data-paper={p} aria-hidden />
            <span className="bd-start__name">{PAPER_WORDS[p].name}</span>
            <span className="bd-start__use">{PAPER_WORDS[p].use}</span>
          </button>
        ))}
      </form>
      {(full || isFull) && (
        <p className="bd-home__full" role="status">
          You have {MAX_BOARDS} boards, which is as many as Mindspark keeps. Delete one below to start another.
        </p>
      )}

      {taught.map((s) => (
        <Link key={s.id} className="bd-home__set" href={`/board/construct/${idSlug(s.id)}` as Route}>
          <SetFigure />
          <span className="bd-home__set-text">
            <strong>Ruler and compasses</strong>
            <span>
              {getConstructionsForSubject(s.id).length} exam constructions that check themselves{finished > 0 ? `. ${finished} done so far.` : "."}
            </span>
          </span>
          <ArrowRight size={20} aria-hidden />
        </Link>
      ))}

      {mine.length > 0 && (
        <section aria-labelledby="bd-mine">
          <h2 id="bd-mine" className="bd-home__title">
            My boards
          </h2>
          <BoardShelf boards={mine.map((b) => shelf(b))} />
        </section>
      )}
      {sketches.length > 0 && (
        <section aria-labelledby="bd-sketches">
          <h2 id="bd-sketches" className="bd-home__title">
            Sketches from questions
          </h2>
          <p className="bd-home__note">Kept with the question they were drawn for. The newest 40 stay.</p>
          <BoardShelf boards={sketches.map((b) => shelf(b, sketchTitle(b, homeworkText)))} />
        </section>
      )}
    </section>
  );
}

/** The start of the question a sketch belongs to, without its maths marks. */
function sketchTitle(board: Board, homework: ReadonlyMap<string, string>): string {
  const { link } = board;
  const stem = link?.kind === "homework" ? homework.get(link.ref) : link ? getQuestionById(link.ref.replace(/^q:/, ""))?.stem : undefined;
  const plain = stem?.replace(/\$([^$]*)\$/g, "$1").replace(/\\(begin|end)\{\w+\}|\\\\|\\[a-zA-Z]+|[{}&]/g, " ").replace(/\s+/g, " ").trim();
  return plain ? `${plain.slice(0, 60)}${plain.length > 60 ? "…" : ""}` : board.title;
}

/** Two arcs crossing over a line: the shape every construction starts with. */
function SetFigure() {
  return (
    <svg className="bd-home__figure" viewBox="0 0 120 84" aria-hidden focusable="false">
      <g className="bd-home__arcs">
        <path d="M52.9 5.2a48 48 0 0 1 0 73.6" />
        <path d="M67.1 5.2a48 48 0 0 0 0 73.6" />
      </g>
      <path className="bd-home__line" d="M22 42h76" />
      <path className="bd-home__made" d="M60 2v80" />
      <circle cx="22" cy="42" r="3.4" />
      <circle cx="98" cy="42" r="3.4" />
    </svg>
  );
}

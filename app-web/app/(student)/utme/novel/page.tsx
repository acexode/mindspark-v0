import Link from "next/link";
import { redirect } from "next/navigation";
import { BookOpenText, Warning } from "@phosphor-icons/react/dist/ssr";
import { getUtmeContent } from "@/lib/content/utme";
import { ChapterList, CharacterGrid, ThemeList } from "@/features/utme/components/novel-sections";
import { utmeAccess } from "@/lib/server/utme/access";

export const metadata = { title: "Set novel — Mindspark" };

export default async function NovelPage() {
  const access = await utmeAccess();
  if (!access.ok) redirect("/utme");
  const novel = getUtmeContent().novel;
  if (!novel) redirect("/utme");
  const questionCount = novel.chapters.reduce((n, c) => n + c.questionIds.length, 0);

  return (
    <section className="page utme novel">
      <header className="utme-head">
        <div>
          <span className="eyebrow">Reading text · UTME {novel.examYears.join(", ")}</span>
          <h1>Study the set novel</h1>
        </div>
        <Link className="utme-chip" href="/utme">
          ← Back to UTME
        </Link>
      </header>

      <section className="utme-hero novel-hero" aria-labelledby="novel-title">
        <div className="novel-hero__grid">
          <div>
            <span className="utme-hero__label">The set novel</span>
            <h2 id="novel-title">
              {novel.title}
              <span> by {novel.author}</span>
            </h2>
            <p className="novel-hero__overview">{novel.overview}</p>
            <dl className="novel-hero__facts">
              <div>
                <dt>Chapters</dt>
                <dd>{novel.chapters.length}</dd>
              </div>
              <div>
                <dt>Narrator</dt>
                <dd>{novel.narrator}</dd>
              </div>
              {novel.publisher && (
                <div>
                  <dt>Publisher</dt>
                  <dd>{novel.publisher}</dd>
                </div>
              )}
              {novel.replaces && (
                <div>
                  <dt>Replaces</dt>
                  <dd>{novel.replaces}</dd>
                </div>
              )}
            </dl>
          </div>
          <div className="novel-hero__cover" aria-hidden="true">
            <BookOpenText size={40} weight="duotone" />
            <b>{novel.title}</b>
            <span>{novel.author}</span>
          </div>
        </div>
        {questionCount > 0 && (
          <div className="utme-card__actions">
            <Link className="btn btn--primary btn--lg" href="/utme/novel/practice">
              Practise all {questionCount} questions
            </Link>
            <Link className="btn btn--lg novel-hero__ghost" href="/utme/novel/practice?chapter=1">
              Start with chapter 1
            </Link>
          </div>
        )}
      </section>

      {!novel.checkedAgainstBook && (
        <aside className="novel-notice" role="note">
          <Warning size={22} weight="fill" aria-hidden="true" />
          <div>
            <b>Read the book itself. These notes do not replace it.</b>
            <p>
              We wrote these notes from published study guides, and a teacher has not yet checked them against the novel. JAMB asks about details no
              summary covers. Until the notes are checked, these questions are for practice only and do not appear in your mocks or count toward your
              predicted score.
            </p>
          </div>
        </aside>
      )}

      <section className="utme-section" aria-labelledby="chapters-title">
        <div className="utme-section__head">
          <h2 id="chapters-title">Chapter by chapter</h2>
          <p>Open a chapter for its summary and what to remember</p>
        </div>
        <ChapterList novel={novel} />
      </section>

      <section className="utme-section" aria-labelledby="people-title">
        <div className="utme-section__head">
          <h2 id="people-title">Characters</h2>
          <p>Questions often swap two characters. Know who did what.</p>
        </div>
        <CharacterGrid novel={novel} />
      </section>

      <section className="utme-section" aria-labelledby="themes-title">
        <div className="utme-section__head">
          <h2 id="themes-title">Themes</h2>
          <p>What the story is about, and where it shows</p>
        </div>
        <ThemeList novel={novel} />
      </section>

      <footer className="novel-sources">
        <span>Sources</span>
        <ul>
          {novel.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer noopener">
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      </footer>
    </section>
  );
}

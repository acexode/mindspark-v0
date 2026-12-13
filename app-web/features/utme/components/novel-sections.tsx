import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import type { UtmeNovel } from "@/lib/content/utme-schema";

function chapterList(chapters: number[]): string {
  if (chapters.length === 1) return `Chapter ${chapters[0]}`;
  return `Chapters ${chapters.slice(0, -1).join(", ")} and ${chapters.at(-1)}`;
}

/** The chapters as an expandable timeline: summary, what to remember, and that chapter's practice. */
export function ChapterList({ novel }: { novel: UtmeNovel }) {
  return (
    <ol className="novel-chapters">
      {novel.chapters.map((c) => (
        <li key={c.number}>
          <details className="novel-chapter">
            <summary>
              <span className="novel-chapter__n num">{String(c.number).padStart(2, "0")}</span>
              <span className="novel-chapter__title">{c.title}</span>
              {c.questionIds.length > 0 && <span className="novel-chapter__count">{c.questionIds.length} questions</span>}
            </summary>
            <div className="novel-chapter__body">
              <p>{c.summary}</p>
              <h4>Remember</h4>
              <ul>
                {c.keyPoints.map((k) => (
                  <li key={k}>{k}</li>
                ))}
              </ul>
              {c.questionIds.length > 0 && (
                <Link className="btn btn--secondary" href={`/utme/novel/practice?chapter=${c.number}`}>
                  Practise chapter {c.number} <ArrowRight size={16} aria-hidden="true" />
                </Link>
              )}
            </div>
          </details>
        </li>
      ))}
    </ol>
  );
}

/** Major characters first, each with what they are like and where they appear. */
export function CharacterGrid({ novel }: { novel: UtmeNovel }) {
  const ordered = [...novel.characters].sort((a, b) => Number(b.major) - Number(a.major));
  return (
    <div className="novel-people">
      {ordered.map((c) => (
        <article key={c.name} className="novel-person" data-major={c.major || undefined}>
          <span className="novel-person__mark" aria-hidden="true">
            {c.name.replace(/^(Mr|Mrs|Dr|Barrister|Uncle)\s+/, "").charAt(0)}
          </span>
          <div>
            <h3>{c.name}</h3>
            <p>{c.role}</p>
            <ul className="novel-traits">
              {c.traits.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <span className="novel-person__where">{chapterList(c.chapters)}</span>
          </div>
        </article>
      ))}
    </div>
  );
}

/** Themes, then the parables and images the novel uses to carry them. */
export function ThemeList({ novel }: { novel: UtmeNovel }) {
  return (
    <div className="novel-themes">
      <dl>
        {novel.themes.map((t) => (
          <div key={t.name} className="novel-theme">
            <dt>{t.name}</dt>
            <dd>
              {t.explanation}
              {t.chapters.length > 0 && <span className="novel-person__where">{chapterList(t.chapters)}</span>}
            </dd>
          </div>
        ))}
      </dl>
      {novel.devices.length > 0 && (
        <aside className="card novel-devices" aria-labelledby="devices-title">
          <h3 id="devices-title">Parables and images</h3>
          {novel.devices.map((d) => (
            <div key={d.name}>
              <b>{d.name}</b> <span className="novel-person__where">Chapter {d.chapter}</span>
              <p>{d.explanation}</p>
            </div>
          ))}
        </aside>
      )}
    </div>
  );
}

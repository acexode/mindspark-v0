import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, BookOpenText, WifiHigh } from "@phosphor-icons/react/dist/ssr";
import { describeInputs, describeOffline } from "@/lib/domain/skills/levels";
import type { SkillDefinition } from "@/lib/domain/skills/types";
import type { LibrarySkill, SkillsLibrary } from "../server/library";
import { SkillIcon } from "./skill-icon";
import { SkillPreview } from "./skill-preview";

const MAX_READY_LINKS = 4;

/** The skills library: what works today, with a live preview, then everything on the way by category. */
export function SkillsLibraryView({ library }: { library: SkillsLibrary }) {
  return (
    <section className="page sk-library">
      <header className="page-header">
        <div>
          <span className="eyebrow">Study tools</span>
          <h1>Skills</h1>
          <p>
            Ways to work with a lesson beyond reading it. Open any of them from the <strong>Study tools</strong> menu at the
            top of a lesson, highlight a passage, or type <strong>/</strong> in the tutor.
          </p>
        </div>
      </header>

      <h2 className="sk-library__label">Ready now</h2>
      <div className="sk-ready">
        {library.available.map((entry) => (
          <ReadySkillCard key={entry.skill.id} entry={entry} />
        ))}
      </div>

      {library.comingSoon.length > 0 && (
        <>
          <h2 className="sk-library__label">
            Coming soon <span>{library.comingSoon.reduce((sum, c) => sum + c.skills.length, 0)} more on the way</span>
          </h2>
          <div className="sk-cats">
            {library.comingSoon.map((category) => (
              <section key={category.id} className="sk-cat" aria-labelledby={`sk-cat-${category.id}`}>
                <header className="sk-cat__head">
                  <h3 id={`sk-cat-${category.id}`}>{category.name}</h3>
                  <p>{category.lead}</p>
                </header>
                <ul className="sk-soon">
                  {category.skills.map((skill) => (
                    <SoonSkillRow key={skill.id} skill={skill} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function ReadySkillCard({ entry }: { entry: LibrarySkill }) {
  const { skill, readyLessons } = entry;
  const shown = readyLessons.slice(0, MAX_READY_LINKS);
  return (
    <article className="sk-card" aria-labelledby={`sk-${skill.id}`}>
      <div className="sk-card__preview">
        <SkillPreview renderer={skill.renderer} variant={skill.variant} />
      </div>
      <div className="sk-card__body">
        <div className="sk-card__title">
          <span className="sk-card__icon">
            <SkillIcon name={skill.icon} size={20} weight="duotone" />
          </span>
          <h3 id={`sk-${skill.id}`}>{skill.name}</h3>
          <code className="sk-card__cmd">{skill.command}</code>
        </div>
        <p className="sk-card__summary">{skill.summary}</p>
        <p className="sk-card__meta">
          <span>
            <BookOpenText size={15} aria-hidden /> {describeInputs(["subtopic"])}
          </span>
          <span>
            <WifiHigh size={15} aria-hidden /> {describeOffline(skill.offline)}
          </span>
        </p>
        {skill.renderer === "dialogue" ? (
          <div className="sk-card__try">
            <p>Works in the tutor</p>
            <p className="sk-card__how">
              Type <code>{skill.command}</code> in the tutor, highlight a passage in a lesson, or pick it from a lesson&apos;s Study tools.
            </p>
            <ul>
              <li>
                <Link href={`/tutor?skill=${skill.id}` as Route}>
                  Start in the tutor <ArrowRight size={14} weight="bold" aria-hidden />
                </Link>
              </li>
            </ul>
          </div>
        ) : shown.length > 0 ? (
          <div className="sk-card__try">
            <p>Ready for</p>
            <ul>
              {shown.map((lesson) => (
                <li key={lesson.href}>
                  <Link href={lesson.href as Route}>
                    {lesson.name} <ArrowRight size={14} weight="bold" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
            {readyLessons.length > shown.length && <p className="sk-card__more">and {readyLessons.length - shown.length} more lessons</p>}
          </div>
        ) : (
          <p className="sk-card__none">Being written for your subjects now. The first lessons arrive soon.</p>
        )}
      </div>
    </article>
  );
}

function SoonSkillRow({ skill }: { skill: SkillDefinition }) {
  return (
    <li className="sk-soon__item">
      <span className="sk-soon__icon">
        <SkillIcon name={skill.icon} size={20} />
      </span>
      <div>
        <p className="sk-soon__name">
          {skill.name} <span className="sk-chip">Soon</span>
        </p>
        <p className="sk-soon__summary">{skill.summary}</p>
        <p className="sk-soon__needs">{describeInputs(skill.inputs)}</p>
      </div>
    </li>
  );
}

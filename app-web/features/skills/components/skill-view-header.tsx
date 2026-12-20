import Link from "next/link";
import type { Route } from "next";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { PrintButton } from "@/features/revision/components/print-button";
import { SkillIcon } from "./skill-icon";

export interface SkillTab {
  id: string;
  name: string;
  icon: string;
  href: string;
  ready: boolean;
}

interface SkillViewHeaderProps {
  eyebrow: string[];
  title: string;
  lead: string;
  lessonHref: string;
  currentSkillId: string;
  tabs: SkillTab[];
  printable: boolean;
}

/** Header for a skill opened on a lesson: where it is, what it is, and the other study tools for the same lesson. */
export function SkillViewHeader({ eyebrow, title, lead, lessonHref, currentSkillId, tabs, printable }: SkillViewHeaderProps) {
  return (
    <header className="sk-head">
      <div className="sk-head__row">
        <div className="sk-head__text">
          <p className="sk-head__eyebrow">
            {eyebrow.map((part, index) => (
              <span key={part}>
                {index > 0 && <span aria-hidden>·</span>}
                {part}
              </span>
            ))}
          </p>
          <h1>{title}</h1>
          <p className="sk-head__lead">{lead}</p>
        </div>
        <div className="sk-head__actions no-print">
          <Link className="btn btn--ghost" href={lessonHref as Route}>
            <ArrowLeft size={18} aria-hidden /> Back to lesson
          </Link>
          {printable && <PrintButton />}
        </div>
      </div>

      {tabs.length > 1 && (
        <nav className="sk-tabs no-print" aria-label="Study tools for this lesson">
          {tabs.map((tab) => (
            <Link key={tab.id} href={tab.href as Route} className="sk-tab" aria-current={tab.id === currentSkillId ? "page" : undefined}>
              <SkillIcon name={tab.icon} size={18} weight={tab.id === currentSkillId ? "fill" : "regular"} />
              <span>{tab.name}</span>
              {!tab.ready && <span className="sk-tab__soon">Soon</span>}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}

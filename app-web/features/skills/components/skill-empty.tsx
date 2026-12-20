import Link from "next/link";
import type { Route } from "next";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { SkillIcon } from "./skill-icon";

interface SkillEmptyProps {
  icon: string;
  title: string;
  body: string;
  primary: { label: string; href: string };
  secondary?: { label: string; href: string };
}

/** The "not written yet" state: a blank page waiting for its notes, with somewhere useful to go instead. */
export function SkillEmpty({ icon, title, body, primary, secondary }: SkillEmptyProps) {
  return (
    <section className="sk-empty" aria-labelledby="sk-empty-title">
      <div className="sk-empty__page" aria-hidden>
        <span className="sk-empty__icon">
          <SkillIcon name={icon} size={30} weight="duotone" />
        </span>
      </div>
      <div className="sk-empty__text">
        <h2 id="sk-empty-title">{title}</h2>
        <p>{body}</p>
        <div className="sk-empty__actions">
          <Link className="btn btn--primary" href={primary.href as Route}>
            {primary.label} <ArrowRight size={18} weight="bold" aria-hidden />
          </Link>
          {secondary && (
            <Link className="btn btn--ghost" href={secondary.href as Route}>
              {secondary.label}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

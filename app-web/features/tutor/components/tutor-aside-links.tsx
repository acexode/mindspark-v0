import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, Footprints, Lifebuoy } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { TutorAsideLink } from "@/lib/domain/tutor/aside-links";

/** Under a tutor reply: places in the app that fit what was just said, chosen by code, never by the model. */
export function TutorAsideLinks({ links }: { links: TutorAsideLink[] }) {
  return (
    <ul className="tutor-aside" aria-label="Also worth a look">
      {links.map((link) => {
        const Icon = link.kind === "stuck" ? Lifebuoy : Footprints;
        return (
          <li key={link.href}>
            <Link className={`tutor-aside__link is-${link.kind}`} href={link.href as Route}>
              <Icon className="tutor-aside__icon" size={18} weight="duotone" aria-hidden />
              <span className="tutor-aside__text">
                <strong>
                  <MathText text={link.title} />
                </strong>
                {link.detail && <small>{link.detail}</small>}
              </span>
              <ArrowRight className="tutor-aside__go" size={14} weight="bold" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { CaretRight, ChatsCircle } from "@phosphor-icons/react";

import type { LinkLike } from "@/components/ui/link-like";

export interface Crumb {
  label: string;
  href?: string;
}

/**
 * Sticky bar above the lesson: where you are, how far through the page you have read, and the tutor.
 * The tutor drawer lives in LessonTutor, so this asks it to open by event.
 */
export function ReadingBar({ crumbs, position, actions, tutor = true, link: A = Link }: { crumbs: Crumb[]; position?: string; actions?: ReactNode; /** Off where there is no tutor to open. */ tutor?: boolean; /** What a crumb is drawn with; the offline app has its own. */ link?: LinkLike }) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const update = () => {
      const root = document.documentElement;
      const max = root.scrollHeight - root.clientHeight;
      setProgress(max > 0 ? Math.min(100, Math.round((root.scrollTop / max) * 100)) : 0);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <div className="reading-bar">
      <nav className="reading-bar__crumbs" aria-label="Breadcrumb">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <span key={`${crumb.label}-${index}`} className="reading-bar__crumb">
              {crumb.href && !last ? <A href={crumb.href}>{crumb.label}</A> : <span aria-current={last ? "page" : undefined}>{crumb.label}</span>}
              {!last && <CaretRight size={12} aria-hidden />}
            </span>
          );
        })}
      </nav>
      <div className="reading-bar__tools">
        {position && <span className="reading-bar__position">{position}</span>}
        {actions}
        {tutor && (
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            aria-controls="lesson-tutor-drawer"
            onClick={() => window.dispatchEvent(new Event("tutor:open"))}
          >
            <ChatsCircle size={16} aria-hidden /> Tutor
          </button>
        )}
      </div>
      <div className="reading-bar__progress" role="progressbar" aria-label="Reading progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
        <span style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}

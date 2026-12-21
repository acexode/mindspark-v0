import { HourglassLow, MoonStars } from "@phosphor-icons/react/dist/ssr";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import { limitMessage, type LimitSurface } from "@/lib/domain/ai-usage/wording";

/**
 * Said once, where a feature fell back because today's online model allowance (or Mindspark's daily ceiling) was
 * used up: what happened, when it comes back, and what still works. Calm on purpose; nothing is broken.
 */
export function LimitNotice({ kind, surface, className }: { kind: LimitKind; surface: LimitSurface; className?: string }) {
  const { title, body } = limitMessage(kind, surface);
  const Icon = kind === "global" ? MoonStars : HourglassLow;
  return (
    <aside className={`limit-note${className ? ` ${className}` : ""}`} role="note" aria-label={title}>
      <span className="limit-note__mark" aria-hidden>
        <Icon size={18} weight="duotone" />
      </span>
      <div className="limit-note__body">
        <p className="limit-note__title">{title}</p>
        <p className="limit-note__text">{body}</p>
      </div>
    </aside>
  );
}

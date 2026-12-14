import Link from "next/link";
import type { Route } from "next";
import type { CSSProperties } from "react";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import type { PlanDay } from "@/lib/domain/planner/types";
import { SlotActions } from "./slot-actions";
import { SLOT_KIND } from "./slot-kind";

/** Today's sessions in full: what, why, a link straight in, and done / skip. */
export function TodaySessions({ day, compact = false }: { day: PlanDay; compact?: boolean }) {
  return (
    <ol className={compact ? "plan-sessions is-compact" : "plan-sessions"}>
      {day.slots.map((slot, i) => {
        const kind = SLOT_KIND[slot.kind];
        const Icon = kind.icon;
        return (
          <li key={slot.key} className="plan-session" data-status={slot.status ?? undefined} style={{ "--s": slot.accent } as CSSProperties}>
            <span className="plan-session__n" aria-hidden>
              {i + 1}
            </span>
            <div className="plan-session__body">
              <p className="plan-session__kicker">
                <Icon size={14} weight="bold" aria-hidden /> {kind.label} · {slot.subjectName}
              </p>
              <h3 className="plan-session__title">{slot.title}</h3>
              {!compact && slot.context && <p className="plan-session__context">{slot.context}</p>}
              {!compact && <p className="plan-session__why">{slot.reason}</p>}
            </div>
            <div className="plan-session__side">
              {slot.status !== "done" && (
                <Link className={compact ? "plan-session__go is-icon" : "btn btn--secondary btn--sm plan-session__go"} href={slot.href as Route} aria-label={compact ? `${kind.action}: ${slot.title}` : undefined}>
                  {compact ? null : kind.action} <ArrowRight size={16} aria-hidden />
                </Link>
              )}
              {!compact && <SlotActions date={day.date} slotKey={slot.key} status={slot.status} title={slot.title} />}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

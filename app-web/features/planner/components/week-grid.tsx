import Link from "next/link";
import type { Route } from "next";
import type { CSSProperties } from "react";
import { Check } from "@phosphor-icons/react/dist/ssr";
import type { PlanDay } from "@/lib/domain/planner/types";
import { dayDate, minutesLabel, SLOT_KIND } from "./slot-kind";

/** The whole week at a glance. Today is lifted; past days show what was marked. */
export function WeekGrid({ days }: { days: PlanDay[] }) {
  return (
    <ol className="week-grid" aria-label="This week">
      {days.map((day) => (
        <li key={day.date} className="week-day" data-today={day.isToday || undefined} data-past={day.past || undefined} aria-current={day.isToday ? "date" : undefined}>
          <header className="week-day__head">
            <span className="week-day__label">{day.isToday ? "Today" : day.label}</span>
            <span className="week-day__date">{dayDate(day.date)}</span>
            {day.minutes > 0 && <span className="week-day__mins">{minutesLabel(day.minutes)}</span>}
          </header>
          {day.note && day.slots.length === 0 ? (
            <p className="week-day__note">{day.note}</p>
          ) : (
            <ul className="week-day__slots">
              {day.slots.map((slot) => (
                <li key={slot.key} style={{ "--s": slot.accent } as CSSProperties} data-status={slot.status ?? undefined}>
                  <Link href={slot.href as Route} className="week-slot" title={`${SLOT_KIND[slot.kind].label}: ${slot.title}. ${slot.reason}`}>
                    <span className="week-slot__kind">
                      {slot.status === "done" && <Check size={11} weight="bold" aria-hidden />}
                      {SLOT_KIND[slot.kind].label}
                      {slot.status === "skipped" && " · skipped"}
                    </span>
                    <span className="week-slot__title">{slot.title}</span>
                    <span className="week-slot__subject">{slot.subjectName}</span>
                  </Link>
                </li>
              ))}
              {day.unmarked > 0 && (
                <li className="week-day__unmarked">
                  {day.unmarked} session{day.unmarked === 1 ? "" : "s"} not marked
                </li>
              )}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}

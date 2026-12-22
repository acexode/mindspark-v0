import Link from "next/link";
import type { Route } from "next";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { vivaKind } from "@/lib/domain/viva/kinds";
import { answered, totalScore } from "@/lib/domain/viva/report";
import type { VivaSession } from "@/lib/domain/viva/types";
import { DeleteSession } from "./delete-session";
import { KIND_ICONS } from "./kind-icons";

const when = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" }).format(new Date(iso));

function status(session: VivaSession): { label: string; tone: "ready" | "live" | "done" | "waiting" } {
  if (session.status === "ready") return { label: "Ready to start", tone: "ready" };
  if (session.status === "live") return { label: `In progress · question ${session.turns.length}`, tone: "live" };
  if (!session.report) return { label: "Feedback not written yet", tone: "waiting" };
  const scores = session.report.answers.map((a) => totalScore(a.scores));
  const average = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length / 4 : 0;
  return { label: `Feedback ready · ${average.toFixed(1)} of 4 on average`, tone: "done" };
}

/** The student's own sessions, newest first. Each is kept until they delete it. */
export function SessionList({ sessions }: { sessions: VivaSession[] }) {
  if (sessions.length === 0) return null;
  return (
    <section className="viva-past" aria-labelledby="viva-past-title">
      <div className="viva-section-head">
        <h2 id="viva-past-title" className="heading-3">
          Your sessions
        </h2>
        <p className="text-sm text-muted">Kept until you delete them. Nothing here changes your course progress.</p>
      </div>
      <ul className="viva-past__list">
        {sessions.map((session) => {
          const kind = vivaKind(session.kind);
          const Icon = KIND_ICONS[session.kind];
          const { label, tone } = status(session);
          const answers = session.turns.filter(answered).length;
          return (
            <li key={session.id} className="viva-past__item">
              <Link href={`/viva/${session.id}` as Route} className="viva-past__link">
                <span className="viva-past__icon" aria-hidden>
                  <Icon size={22} weight="duotone" />
                </span>
                <span className="viva-past__body">
                  <strong className="viva-past__title">{session.title}</strong>
                  <span className="viva-past__meta">
                    {kind?.title ?? "Practice"} · {when(session.createdAt)}
                    {answers > 0 ? ` · ${answers} answer${answers === 1 ? "" : "s"}` : ""}
                  </span>
                </span>
                <span className="viva-past__status" data-tone={tone}>
                  {label}
                </span>
                <ArrowRight size={18} className="viva-past__go" aria-hidden />
              </Link>
              <DeleteSession id={session.id} title={session.title} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, ChalkboardTeacher, SealCheck } from "@phosphor-icons/react/dist/ssr";

interface TeachBackInviteProps {
  href: string;
  subtopicName: string;
  audience: string;
  best?: number;
  badge?: boolean;
}

/** Offered at the end of a lesson, after its last check. Never forced. */
export function TeachBackInvite({ href, subtopicName, audience, best, badge }: TeachBackInviteProps) {
  return (
    <section className="tb-invite" aria-labelledby="tb-invite-title">
      <span className="tb-invite__icon" aria-hidden>
        <ChalkboardTeacher size={28} weight="duotone" />
      </span>
      <div className="tb-invite__text">
        <h2 id="tb-invite-title">Could you teach it?</h2>
        <p>
          Explain {subtopicName.toLowerCase()} in your own words, as if to {audience}. You will see which key ideas you covered and get one question on anything you left out.
        </p>
        {(best !== undefined || badge) && (
          <p className="tb-invite__status">
            {badge && (
              <span className="tb-invite__badge">
                <SealCheck size={16} weight="fill" aria-hidden /> Teaching Mastery
              </span>
            )}
            {best !== undefined && <span>Your best: {best}%</span>}
          </p>
        )}
      </div>
      <Link className="btn btn--secondary tb-invite__go" href={href as Route}>
        {best !== undefined ? "Teach it again" : "Teach it back"} <ArrowRight size={18} aria-hidden />
      </Link>
    </section>
  );
}

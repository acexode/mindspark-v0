import { Fire, GraduationCap, Lightning } from "@phosphor-icons/react/dist/ssr";
import { levelProgress } from "@/lib/domain/student/level";

export interface AcademicSummary {
  programmeShortName: string;
  year: string;
  semester: 1 | 2;
  enrolledCount: number;
  totalUnits: number;
}

interface Props {
  xp: number;
  streak: number;
  /** Present only for undergraduates, in place of XP and the streak. */
  summary?: AcademicSummary;
}

/** The foot of a student's sidebar. */
export function StudentFooter({ xp, streak, summary }: Props) {
  const progress = levelProgress(xp);
  if (summary) {
    return (
      <>
        <div className="sidebar__full">
          <strong className="sidebar__programme">{summary.programmeShortName}</strong>
          <span className="sidebar__meta">
            {summary.year} · Semester {summary.semester}
            <br />
            {summary.enrolledCount} course{summary.enrolledCount === 1 ? "" : "s"} · {summary.totalUnits} unit
            {summary.totalUnits === 1 ? "" : "s"}
          </span>
        </div>
        <div className="sidebar__mini" title={`${summary.programmeShortName} · ${summary.year}`}>
          <GraduationCap size={22} aria-hidden />
        </div>
      </>
    );
  }
  return (
    <>
      <div className="sidebar__full">
        <div className="sidebar__row">
          <span className="sidebar__streak">
            <Fire size={18} weight="fill" aria-hidden /> {streak} day{streak === 1 ? "" : "s"}
          </span>
          <span className="sidebar__xp">
            <Lightning size={13} weight="fill" aria-hidden /> {xp.toLocaleString("en")} XP
          </span>
        </div>
        <div className="sidebar__level">
          Level {progress.level} <span>· {progress.toNext} XP to level {progress.level + 1}</span>
        </div>
        <div className="sidebar__progress" role="img" aria-label={`${progress.percent}% of the way to level ${progress.level + 1}`}>
          <span className="sidebar__progress-fill" style={{ ["--p" as string]: progress.percent }} />
        </div>
      </div>
      <div className="sidebar__mini" title={`${streak} day streak · ${xp} XP`}>
        <Fire size={20} weight="fill" aria-hidden />
        {streak}
      </div>
    </>
  );
}

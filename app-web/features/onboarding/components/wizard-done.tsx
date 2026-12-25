import { classLevelName } from "@/lib/domain/classes/labels";
import type { Programme } from "@/lib/content/schema";
import type { SelectableSubject } from "@/features/onboarding/lib/selectable-subjects";
import type { WizardData } from "@/features/onboarding/lib/wizard-state";

const GOAL_LABELS = {
  foundations: "Build strong foundations",
  school: "Improve school performance",
  exam: "Prepare for an exam",
  research: "Go deeper for research",
} as const;

const CONFETTI = ["#3d3fd6", "#ffc53d", "#0f8a80", "#c8336b", "#7b3fe4", "#e2620b"];

/** The last step: a summary of the choices and, for secondary students only, a small celebration. */
export function WizardDone({
  data,
  programmes,
  subjects,
  chosen,
  totalUnits,
}: {
  data: WizardData;
  programmes: Programme[];
  subjects: SelectableSubject[];
  chosen: string[];
  totalUnits: number;
}) {
  const undergraduate = data.level === "undergraduate";
  const programme = programmes.find((p) => p.slug === data.programmeId);
  const names = chosen.map((id) => subjects.find((s) => s.id === id)?.name).filter(Boolean) as string[];

  return (
    <div className="wizard-done">
      {!undergraduate && (
        <div className="confetti" aria-hidden>
          {Array.from({ length: 18 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 97) % 100}%`, background: CONFETTI[i % CONFETTI.length], animationDelay: `${(i % 6) * 0.12}s` }} />
          ))}
        </div>
      )}
      <dl className="wizard-summary">
        <div>
          <dt>Name</dt>
          <dd>{data.name}</dd>
        </div>
        <div>
          <dt>{undergraduate ? "Year" : "Class"}</dt>
          <dd>{classLevelName(data.classLevel)}</dd>
        </div>
        {undergraduate && programme && (
          <div>
            <dt>Programme</dt>
            <dd>
              {programme.name} · Semester {data.semester}
            </dd>
          </div>
        )}
        <div>
          <dt>{undergraduate ? "Courses" : "Subjects"}</dt>
          <dd>
            {names.length}
            {undergraduate && ` · ${totalUnits} units`}
            <small>{names.slice(0, 6).join(", ")}{names.length > 6 ? `, and ${names.length - 6} more` : ""}</small>
          </dd>
        </div>
        <div>
          <dt>Goal</dt>
          <dd>{GOAL_LABELS[data.goal]}</dd>
        </div>
      </dl>
    </div>
  );
}

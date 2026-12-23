import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { MathText } from "@/components/ui/math-text";
import type { WorkspaceProblem } from "@/lib/domain/maths-workspace/problems";

/** Problems by topic and subtopic, each shown by its own equation or expression so a student can pick one by eye. */
export interface ProblemGroup {
  topicSlug: string;
  topicName: string;
  subtopics: Array<{
    name: string;
    problems: Array<Pick<WorkspaceProblem, "ref" | "start" | "kind" | "goal"> & { done: boolean; href: string }>;
  }>;
}

const GOAL_VERBS = { simplify: "Simplify", expand: "Expand", factorise: "Factorise" } as const;

function verbFor(problem: Pick<WorkspaceProblem, "kind" | "goal">): string {
  if (problem.kind === "rewrite") return GOAL_VERBS[problem.goal ?? "simplify"];
  return problem.kind === "evaluate" ? "Work out" : "Solve";
}

export function ProblemList({ groups }: { groups: ProblemGroup[] }) {
  return (
    <div className="mw-groups">
      {groups.map((group) => (
        <section key={group.topicSlug} className="mw-group" aria-labelledby={`mw-topic-${group.topicSlug}`}>
          <h2 id={`mw-topic-${group.topicSlug}`} className="mw-group__title">
            {group.topicName}
          </h2>
          {group.subtopics.map((subtopic) => (
            <div key={subtopic.name} className="mw-sub">
              <h3 className="mw-sub__title">{subtopic.name}</h3>
              <ul className="mw-problems">
                {subtopic.problems.map((problem) => (
                  <li key={problem.ref}>
                    <Link className="mw-problem-link" href={problem.href as Route}>
                      <span className="mw-problem-link__verb">{verbFor(problem)}</span>
                      <span className="mw-problem-link__math">
                        {/* A pair of equations goes one under the other: side by side it does not fit the card. */}
                        {(problem.kind === "system" ? problem.start.split(",\\quad ") : [problem.start]).map((piece) => (
                          <span key={piece} className="mw-problem-link__line">
                            <MathText text={`$${piece}$`} />
                          </span>
                        ))}
                      </span>
                      {problem.done ? (
                        <span className="mw-problem-link__done">
                          <CheckCircle size={16} weight="fill" aria-hidden /> Answered
                        </span>
                      ) : (
                        <ArrowRight className="mw-problem-link__go" size={18} aria-hidden />
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

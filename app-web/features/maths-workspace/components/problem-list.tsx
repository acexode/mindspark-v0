import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { MathText } from "@/components/ui/math-text";

/** Problems by topic and subtopic, each shown by its own equation or expression so a student can pick one by eye. */
export interface ProblemGroup {
  topicSlug: string;
  topicName: string;
  subtopics: Array<{
    name: string;
    problems: Array<{ ref: string; start: string; kind: "solve" | "evaluate"; done: boolean; href: string }>;
  }>;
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
                      <span className="mw-problem-link__verb">{problem.kind === "solve" ? "Solve" : "Work out"}</span>
                      <span className="mw-problem-link__math">
                        <MathText text={`$${problem.start}$`} />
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

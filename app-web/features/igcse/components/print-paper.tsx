import { MathText } from "@/components/ui/math-text";
import { QuestionFigure } from "@/components/ui/question-figure";
import type { IgcsePaper, IgcseSubject } from "@/lib/content/igcse-schema";
import type { PublicPaperPart, PublicPaperQuestion } from "@/lib/content/paper-question-schema";
import { partName } from "@/lib/domain/igcse/boxes";
import { FormulaList } from "./formula-dialog";
import { hasContext, QuestionContext } from "./question-context";

interface Props {
  subject: IgcseSubject;
  paper: IgcsePaper;
  questions: PublicPaperQuestion[];
  outOf: number;
  minutes: number;
  short: boolean;
}

export const lengthOf = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours > 0 && `${hours} ${hours === 1 ? "hour" : "hours"}`, rest > 0 && `${rest} minutes`].filter(Boolean).join(" ");
};

/** Room to work, by how much there is to do: about a line and a half of writing for each mark. */
const spaceFor = (part: PublicPaperPart) => `${part.answer.kind === "written" ? 16 + part.marks * 12 : 6 + part.marks * 11}mm`;

function AnswerLine({ part }: { part: PublicPaperPart }) {
  const { answer } = part;
  if (answer.kind === "written") return null;
  if (answer.kind === "choice") {
    return (
      <ul className="ig-print__options">
        {answer.options.map((option, i) => (
          <li key={i}>
            <MathText text={option} />
          </li>
        ))}
      </ul>
    );
  }
  const labels = answer.kind === "numbers" ? (answer.labels ?? Array.from({ length: answer.count }, () => "")) : ["before" in answer ? (answer.before ?? "") : ""];
  const after = "after" in answer ? answer.after : undefined;
  return (
    <p className="ig-print__line">
      {labels.map((label, i) => (
        <span key={i}>
          {label && <MathText text={label} />} <i /> {after && <MathText text={after} />}
        </span>
      ))}
    </p>
  );
}

/** The paper on A4, to be written on: a front page with the rules and formulas, then the questions with room to work. */
export function PrintPaper({ subject, paper, questions, outOf, minutes, short }: Props) {
  return (
    <div className="ig-print">
      <header className="ig-print__front">
        <p>Mindspark practice paper</p>
        <h1>
          {subject.displayName} {subject.code}, {subject.tier}
        </h1>
        <h2>
          {paper.name}: {paper.calculator ? "calculator" : "no calculator"}
        </h2>
        <dl>
          <div>
            <dt>Time</dt>
            <dd>{lengthOf(minutes)}</dd>
          </div>
          <div>
            <dt>Marks</dt>
            <dd>{outOf}</dd>
          </div>
          <div>
            <dt>Name</dt>
            <dd className="ig-print__blank" />
          </div>
          <div>
            <dt>Date</dt>
            <dd className="ig-print__blank" />
          </div>
        </dl>
        {short && <p>This paper is shorter than the real one, because we don&apos;t have enough questions yet. The time is shortened to match.</p>}
        <h3>Before you start</h3>
        <ul>
          {[...subject.rules, ...paper.rules].map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
          <li>The marks for each part are in brackets.</li>
          <li>Have squared paper ready for graphs and drawings.</li>
        </ul>
        <h3>List of formulas</h3>
        <FormulaList formulas={subject.formulas} />
      </header>
      <ol className="ig-print__questions">
        {questions.map((q, i) => (
          <li key={q.id}>
            <b className="ig-print__number">{i + 1}</b>
            <div>
              {hasContext(q) && (
                <div className="ig-print__context">
                  <QuestionContext question={q} />
                </div>
              )}
              {q.parts.map((part) => (
                <div key={part.label} className="ig-print__part">
                  <div className="ig-print__prompt">
                    {part.label && <span>{partName(part.label)}</span>}
                    <p>
                      <MathText text={part.prompt} />
                    </p>
                  </div>
                  {part.media && <QuestionFigure media={part.media} />}
                  <div style={{ height: spaceFor(part) }} />
                  <div className="ig-print__foot">
                    <AnswerLine part={part} />
                    <span>[{part.marks}]</span>
                  </div>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ol>
      <p className="ig-print__end">End of paper</p>
    </div>
  );
}

import { MathText } from "@/components/ui/math-text";
import { marksOf, type PaperQuestion } from "@/lib/content/paper-question-schema";
import { answerLine } from "@/lib/domain/igcse/answer-text";
import { partName } from "@/lib/domain/igcse/boxes";

/** The mark scheme for a printed paper, on pages of its own. Rendered only once the student has asked for it, or handed in. */
export function PrintScheme({ title, questions }: { title: string; questions: PaperQuestion[] }) {
  return (
    <div className="ig-print ig-scheme">
      <h1>Mark scheme</h1>
      <p>{title}</p>
      <p className="ig-scheme__key">
        <b>M</b> is for a method, even if the answer is wrong. <b>A</b> is for an answer, and needs the method. <b>B</b> stands on its own. A right answer earns every mark of its part, unless the question asks you to show your working.
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Question</th>
            <th scope="col">Answer</th>
            <th scope="col">Marks for the working</th>
            <th scope="col">Marks</th>
          </tr>
        </thead>
        {questions.map((q, i) => (
          <tbody key={q.id}>
            {q.parts.map((part) => {
              return (
                <tr key={part.label}>
                  <th scope="row">
                    {i + 1}
                    {partName(part.label)}
                  </th>
                  <td>
                    <MathText text={answerLine(part.answer)} />
                  </td>
                  <td>
                    <ul>
                      {part.working.map((step, n) => (
                        <li key={n}>
                          <b>
                            {step.code}
                            {step.marks}
                          </b>{" "}
                          <MathText text={step.text} />
                          {step.latex && (
                            <span className="ig-step__maths">
                              <MathText text={`$${step.latex}$`} />
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td>{part.marks}</td>
                </tr>
              );
            })}
          </tbody>
        ))}
        <tfoot>
          <tr>
            <th scope="row" colSpan={3}>
              Total
            </th>
            <td>{questions.reduce((n, q) => n + marksOf(q), 0)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

import { MathText } from "@/components/ui/math-text";
import { QuestionFigure } from "@/components/ui/question-figure";
import type { PublicPaperQuestion } from "@/lib/content/paper-question-schema";

type Context = Pick<PublicPaperQuestion, "stem" | "media" | "table">;

export const hasContext = (q: Context): boolean => Boolean(q.stem || q.media || q.table);

/** What all the parts share: the words, the picture and the table. */
export function QuestionContext({ question }: { question: Context }) {
  const { stem, media, table } = question;
  return (
    <>
      {stem && (
        <p className="ig-stem">
          <MathText text={stem} />
        </p>
      )}
      {media && <QuestionFigure media={media} />}
      {table && (
        <div className="ig-table" tabIndex={0} role="region" aria-label="Table for this question">
          <table>
            <thead>
              <tr>
                {table.headers.map((header, i) => (
                  <th key={i} scope="col">
                    <MathText text={header} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, i) =>
                    i === 0 ? (
                      <th key={i} scope="row">
                        <MathText text={cell} />
                      </th>
                    ) : (
                      <td key={i}>
                        <MathText text={cell} />
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

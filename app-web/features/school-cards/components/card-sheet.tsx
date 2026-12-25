import { placeWords } from "@/lib/domain/schools/names";
import { fitOf, shrinkOf, STUDENT_LETTERS } from "@/lib/domain/school-cards/layout";
import type { CardFace } from "@/lib/domain/school-cards/types";
import { average, dayAt, figure, ordinal } from "@/lib/domain/school-cards/words";
import type { ReportCard } from "@/lib/domain/school-results/types";
import { SheetFoot } from "./sheet-foot";
import { SheetMarks } from "./sheet-marks";

/** A name longer than this is set smaller, so the letterhead stays on two lines. */
const LONG_SCHOOL = 34;

/** One student's report sheet: one A4 page, black on white in every theme. What is on the screen is what prints. */
export function CardSheet({ card, face }: { card: ReportCard; face: CardFace }) {
  const facts: Array<[string, string]> = [
    ["Class", card.className],
    ["Students in class", String(card.classSize)],
    ...(card.student.admissionNo ? [["Admission number", card.student.admissionNo] as [string, string]] : []),
  ];
  const sums: Array<[string, string, string?]> = [
    ["Total marks", figure(card.total), `of ${figure(card.outOf)}`],
    ["Average", average(card.average)],
    ...(card.yearAverage !== undefined ? [["Average for the year", average(card.yearAverage)] as [string, string]] : []),
    ...(card.position !== undefined ? [["Place in class", ordinal(card.position), `of ${card.classSize}`] as [string, string, string]] : []),
    ...(card.classAverage !== undefined ? [["Class average", average(card.classAverage)] as [string, string]] : []),
  ];
  const place = placeWords(card.school);
  const shrink = shrinkOf(card);
  return (
    <article className="rc-sheet" data-fit={fitOf(card)} style={shrink < 1 ? ({ "--shrink": shrink } as React.CSSProperties) : undefined} aria-label={`Report sheet for ${card.student.name}`}>
      <header className="rc-head">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small data URL the school saved */}
        {face.logo && <img src={face.logo} alt="" className="rc-logo" />}
        <div>
          <p className="rc-school" data-long={card.school.name.length > LONG_SCHOOL || undefined}>
            {card.school.name}
          </p>
          {!card.school.name.endsWith(place) && <p className="rc-place">{place}</p>}
        </div>
      </header>

      <div className="rc-title">
        <h2>{card.termName} report</h2>
        <p>{card.year}</p>
      </div>

      <section className="rc-who" data-long={card.student.name.length > STUDENT_LETTERS || undefined}>
        <h3>{card.student.name}</h3>
        <dl>
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <SheetMarks card={card} termNames={face.termNames} />

      <dl className="rc-sums">
        {sums.map(([label, value, of]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {value} {of && <span>{of}</span>}
            </dd>
          </div>
        ))}
      </dl>

      <SheetFoot card={card} timeZone={face.timeZone} />
      <p className="rc-colophon">
        <span>Published {dayAt(card.publishedAt, face.timeZone)}</span>
        <span>Prepared with Mindspark</span>
      </p>
    </article>
  );
}

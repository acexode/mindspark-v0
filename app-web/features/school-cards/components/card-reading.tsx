import Link from "next/link";
import type { Route } from "next";
import type { BehindMark } from "@/lib/domain/school-cards/topics";
import type { MyCard } from "@/lib/domain/school-cards/types";
import { average, dayAt, dayOn, gradeKey, inShort, ordinal, sinceLast, termTitle, type Reader } from "@/lib/domain/school-cards/words";
import { plural } from "@/lib/domain/family/words";
import { RATING_MAX, type ReportCard } from "@/lib/domain/school-results/types";
import { SubjectMarks } from "./subject-marks";
import { WorkOn } from "./work-on";

interface Props {
  mine: MyCard;
  /** The term before, if there is one, to say whether the average went up. */
  before: ReportCard | undefined;
  reader: Reader;
  behind: BehindMark[];
  /** Where others can reach this server, for the links a parent sends. */
  site: string | null;
  timeZone: string;
  /** The page with the school's own sheet, to print. */
  printAt: string;
}

/** A published card to read on a phone: what it says first, then every mark. The paper sheet is one tap away. */
export function CardReading({ mine: { card, broughtIn }, before, reader, behind, site, timeZone, printAt }: Props) {
  const { attendance } = card;
  const since = sinceLast(card, before);
  const facts: Array<[string, string, (string | null)?]> = [
    ["Average", `${average(card.average)} out of 100`, since],
    ...(card.yearAverage !== undefined ? [["Average for the year", `${average(card.yearAverage)} out of 100`] as [string, string]] : []),
    ...(card.position !== undefined && card.classSize > 1 ? [["Place in class", `${ordinal(card.position)} of ${card.classSize}`] as [string, string]] : []),
    ...(card.classAverage !== undefined && card.classSize > 1 ? [["Class average", `${average(card.classAverage)} out of 100`] as [string, string]] : []),
    ...(attendance && attendance.opened > 0 ? [["In school", `${attendance.present} of ${plural(attendance.opened, "day")}`, attendance.late > 0 ? `Late on ${plural(attendance.late, "day")}` : null] as [string, string, string | null]] : []),
    ...(card.nextTermStarts ? [["Next term starts", dayOn(card.nextTermStarts)] as [string, string]] : []),
  ];
  return (
    <>
      <header className="rc-read__head">
        <h1>{termTitle(card)}</h1>
        <p>
          {reader.kind === "parent" && `${card.student.name}, `}
          {card.className}, {card.school.name}. Published {dayAt(card.publishedAt, timeZone)}.
        </p>
      </header>
      {broughtIn && <p className="banner banner--info">This came from a file you brought in, so Mindspark hasn&apos;t checked it with the school. Only you can see it here.</p>}
      <p className="rc-read__lead">{inShort(card, reader).join(" ")}</p>
      <Link className="btn btn--primary rc-read__print" href={printAt as Route}>
        See the school&apos;s report sheet
      </Link>

      <dl className="rc-facts">
        {facts.map(([label, value, more]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {value}
              {more && <span>{more}</span>}
            </dd>
          </div>
        ))}
      </dl>

      {behind.length > 0 && <WorkOn behind={behind} reader={reader} site={site} />}
      <SubjectMarks card={card} />
      <Said card={card} />

      {card.corrections.length > 0 && (
        <section className="rc-section" aria-labelledby="rc-corrected">
          <h2 id="rc-corrected">Corrected by the school</h2>
          <p>These marks were changed after the results were published. Everything on this page is up to date.</p>
          <ul className="rc-plain">
            {card.corrections.map((c, i) => (
              <li key={i}>
                {c.said} <span>{dayAt(c.at, timeZone)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rc-section" aria-labelledby="rc-grades">
        <h2 id="rc-grades">What the grades mean</h2>
        <dl className="rc-grades">
          {gradeKey(card.bands).map((g) => (
            <div key={g.grade}>
              <dt>{g.grade}</dt>
              <dd>
                {g.from} to {g.to} <span>{g.remark}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}

function Said({ card }: { card: ReportCard }) {
  const comments = [["class teacher", card.teacherComment] as const, ["head", card.headComment] as const].filter(([, c]) => c?.text);
  if (comments.length === 0 && card.ratings.length === 0) return null;
  return (
    <section className="rc-section" aria-labelledby="rc-said">
      <h2 id="rc-said">From the school</h2>
      {comments.map(([who, c]) => (
        <figure key={who} className="rc-said">
          <blockquote>{c!.text}</blockquote>
          <figcaption>{c!.by ? `${c!.by}, ${who}` : `The ${who}`}</figcaption>
        </figure>
      ))}
      {card.ratings.length > 0 && (
        <dl className="rc-rated">
          {card.ratings.map((r) => (
            <div key={r.name}>
              <dt>{r.name}</dt>
              <dd>
                {r.value} of {RATING_MAX}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

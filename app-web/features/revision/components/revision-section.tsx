import { MathBlock, MathText } from "@/components/ui/math-text";
import type { RevisionSection } from "@/lib/content/revision-schema";
import { runsOver } from "@/lib/domain/revision/pages";

/** One block of a revision card. Every kind reads at a glance and prints in ink. `topOfColumn` starts a new printed column with it. */
export function RevisionSectionView({ section, number, topOfColumn }: { section: RevisionSection; number: number; topOfColumn?: boolean }) {
  return (
    <section className="rev-section" data-kind={section.kind} data-top={topOfColumn || undefined} data-long={runsOver(section) || undefined} aria-labelledby={`rev-s${number}`}>
      <h2 className="rev-section__title" id={`rev-s${number}`}>
        <span className="rev-section__num" aria-hidden>
          {String(number).padStart(2, "0")}
        </span>
        {section.title}
      </h2>
      <SectionBody section={section} />
    </section>
  );
}

function SectionBody({ section }: { section: RevisionSection }) {
  switch (section.kind) {
    case "definitions":
      return (
        <dl className="rev-defs">
          {section.items.map((item) => (
            <div key={item.term} className="rev-defs__row">
              <dt>
                <MathText text={item.term} />
              </dt>
              <dd>
                <MathText text={item.text} />
              </dd>
            </div>
          ))}
        </dl>
      );

    case "formulas":
      return (
        <ul className="rev-formulas">
          {section.items.map((item) => (
            <li key={item.label} className="rev-formula">
              <span className="rev-formula__label">
                <MathText text={item.label} />
              </span>
              <MathBlock latex={item.latex} />
              {item.note && (
                <span className="rev-formula__note">
                  <MathText text={item.note} />
                </span>
              )}
            </li>
          ))}
        </ul>
      );

    case "facts":
    case "tips":
      return (
        <ul className="rev-points">
          {section.items.map((item, index) => (
            <li key={index}>
              <MathText text={item.text} />
            </li>
          ))}
        </ul>
      );

    case "table":
      return (
        <div className="rev-table">
          <table>
            <thead>
              <tr>
                {section.headers.map((header) => (
                  <th key={header} scope="col">
                    <MathText text={header} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {section.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>
                      <MathText text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case "diagram":
      return (
        <figure className="rev-diagram">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={section.src} alt={section.alt} loading="lazy" />
          {section.caption && (
            <figcaption>
              <MathText text={section.caption} />
            </figcaption>
          )}
        </figure>
      );
  }
}

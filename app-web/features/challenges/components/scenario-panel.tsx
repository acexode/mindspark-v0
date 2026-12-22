import { MathText } from "@/components/ui/math-text";
import type { PublicChallenge } from "@/lib/domain/challenges/public";
import { formatNumber, formatQuantity } from "@/lib/domain/challenges/units";

/**
 * The brief: who, where and what they need, then the numbers to work with. On a wide screen it sits beside the
 * stages so the student can look back at it; on a phone it opens above them.
 */
export function ScenarioPanel({ scenario, compact = false }: { scenario: PublicChallenge["scenario"]; compact?: boolean }) {
  return (
    <div className="chl-brief" data-compact={compact || undefined}>
      <p className="chl-brief__setting">
        <MathText text={scenario.setting} />
      </p>

      {scenario.image && (
        <figure className="chl-figure">
          {/* A plain img: the drawings are small static SVGs in public/ and need no optimisation. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={scenario.image.src} alt={scenario.image.alt} loading="lazy" />
          {scenario.image.caption && <figcaption>{scenario.image.caption}</figcaption>}
        </figure>
      )}

      {scenario.facts.length > 0 && (
        <section aria-label="The figures">
          <h3 className="chl-brief__head">The figures</h3>
          <dl className="chl-facts">
            {scenario.facts.map((fact) => (
              <div key={fact.id}>
                <dt>
                  <MathText text={fact.label} />
                </dt>
                <dd className="num">{formatQuantity(fact.value, fact.unit, fact.noun)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {scenario.tables.map((table) => (
        <section key={table.title} aria-label={table.title}>
          <h3 className="chl-brief__head">{table.title}</h3>
          <div className="chl-table-wrap">
            <table className="chl-table">
              <thead>
                <tr>
                  {table.columns.map((col) => (
                    <th key={col} scope="col">
                      <MathText text={col} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, c) =>
                      c === 0 ? (
                        <th key={c} scope="row">
                          {typeof cell === "number" ? formatNumber(cell) : <MathText text={cell} />}
                        </th>
                      ) : (
                        <td key={c} className={typeof cell === "number" ? "num" : undefined}>
                          {typeof cell === "number" ? formatNumber(cell) : <MathText text={cell} />}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {table.note && <p className="chl-table__note">{table.note}</p>}
        </section>
      ))}
    </div>
  );
}

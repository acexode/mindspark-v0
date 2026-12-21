import { MathText } from "@/components/ui/math-text";
import type { Lab } from "@/lib/content/lab-schema";

/** The practical sheet: apparatus and method, as a WAEC/NECO instruction sheet sets them out. */
export function LabBrief({ lab }: { lab: Pick<Lab, "apparatus" | "method"> }) {
  return (
    <div className="lab-brief">
      <section aria-labelledby="lab-apparatus">
        <h3 id="lab-apparatus" className="lab-brief__head">Apparatus</h3>
        <ul className="lab-brief__apparatus">
          {lab.apparatus.map((item) => (
            <li key={item}>
              <MathText text={item} />
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="lab-method">
        <h3 id="lab-method" className="lab-brief__head">Method</h3>
        <ol className="lab-brief__method">
          {lab.method.map((step) => (
            <li key={step}>
              <MathText text={step} />
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

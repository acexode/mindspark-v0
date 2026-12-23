import type { Rounding } from "@/lib/domain/calculator/format";
import { show } from "@/lib/domain/calculator/format";
import type { Value } from "@/lib/domain/calculator/types";

/** A number as it is written, with its power of ten raised. */
export function Figure({ value, rounding = "full", after = "" }: { value: Value; rounding?: Rounding; after?: string }) {
  const { text, exp } = show(value, rounding);
  return (
    <span className="cal-figure">
      {text}
      {exp !== null && (
        <span className="cal-figure__exp">
          {" × 10"}
          <sup>{String(exp).replace("-", "−")}</sup>
        </span>
      )}
      {after}
    </span>
  );
}

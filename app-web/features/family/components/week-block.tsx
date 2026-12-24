import type { WeekWords } from "@/lib/domain/family/week";

export function WeekBlock({ week, name }: { week: WeekWords | null; name: string }) {
  if (!week) return <p className="fam-week__line">{name} shares their results with you. Open the page to see them.</p>;
  return (
    <>
      <p className="fam-week__line">{week.sentences.join(" ")}</p>
      {week.help && (
        <div className="fam-help">
          <h3>How you can help</h3>
          <p>{week.help}</p>
        </div>
      )}
    </>
  );
}

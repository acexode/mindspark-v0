import type { CardFace } from "@/lib/domain/school-cards/types";
import type { ReportCard } from "@/lib/domain/school-results/types";
import { CardSheet } from "./card-sheet";
import { PrintNow } from "./print-now";

/** One school's sheet as it prints, for a student or parent. */
export function PaperCopy({ card, face, back }: { card: ReportCard; face: CardFace; back: React.ReactNode }) {
  return (
    <>
      <div className="rc-bar no-print">
        {back}
        <PrintNow>Print or save as PDF</PrintNow>
      </div>
      <div className="rc-paper">
        <CardSheet card={card} face={face} />
      </div>
    </>
  );
}

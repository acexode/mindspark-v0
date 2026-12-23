import type { ReactNode } from "react";
import { PassagePanel } from "@/features/mistakes/components/passage-panel";
import type { Passage, PublicQuestion } from "@/lib/content/schema";

/** A question with the passage it is about beside it, or above it inside a lesson. Without a passage, just the question. */
export function WithPassage({
  question,
  passages,
  stacked = false,
  children,
}: {
  question: PublicQuestion;
  passages?: Record<string, Passage>;
  stacked?: boolean;
  children: ReactNode;
}) {
  const passage = question.passageId ? passages?.[question.passageId] : undefined;
  if (!passage) return <>{children}</>;
  return (
    <div className={stacked ? "passage-stack" : "passage-split"}>
      <PassagePanel passage={passage} stem={question.stem} />
      {children}
    </div>
  );
}

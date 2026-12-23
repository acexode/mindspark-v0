"use client";

import { SketchIt } from "@/features/board/components/sketch-it";
import type { BoardLink } from "@/lib/domain/board/types";
import { sketchHelps } from "@/lib/domain/board/sketchable";
import { calculatorHelps } from "@/lib/domain/calculator/calculator-helps";
import { CalculatorButton } from "./calculator-button";

interface QuestionToolsProps {
  question: { stem: string; media?: unknown; passageId?: string; options?: ReadonlyArray<{ text: string }> };
  link: BoardLink;
  calculatorNote?: string;
}

/** What helps to work a question out: the drawing board and the calculator, each only where it is of use. */
export function QuestionTools({ question, link, calculatorNote }: QuestionToolsProps) {
  const sketch = sketchHelps(question);
  const calculator = calculatorHelps(question);
  if (!sketch && !calculator) return null;
  return (
    <div className="qc-aids">
      {calculator && <CalculatorButton note={calculatorNote} />}
      {sketch && <SketchIt key={link.ref} link={link} />}
    </div>
  );
}

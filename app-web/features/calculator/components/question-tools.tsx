"use client";

import { calculatorHelps, type Calculable } from "@/lib/domain/calculator/calculator-helps";
import { CalculatorButton } from "./calculator-button";

/** The calculator under a question, where there is something to work out. */
export function QuestionTools({ question, calculatorNote }: { question: Calculable; calculatorNote?: string }) {
  if (!calculatorHelps(question)) return null;
  return (
    <div className="qc-aids">
      <CalculatorButton note={calculatorNote} />
    </div>
  );
}

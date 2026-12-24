import { describe, expect, it } from "vitest";
import { getLab, labMatchesQuestion } from "./labs";
import { getContentIndex } from "./loader";

/**
 * Every bank question that offers one of these experiments, read one by one before it was listed. If a new question
 * or phrase changes a list, read the question: does the experiment really show what it asks about?
 */
const MATCHES: Record<string, string[]> = {
  "sec.physics.lab.metre-bridge": ["current-and-ohms-law.q041", "resistor-networks.q034", "resistor-networks.q052"],
  "sec.physics.lab.principle-of-moments": ["q005", "q009", "q034", "q035", "q038"].map((q) => `moments-and-levers.${q}`),
  "sec.physics.lab.method-of-mixtures": ["q010", "q014", "q015", "q027", "q049", "q057"].map((q) => `heat-capacity.${q}`),
  "sec.chemistry.lab.alkali-metal-salts": ["qualitative-analysis.q001", "qualitative-analysis.q045"],
  "sec.chemistry.lab.disappearing-cross": ["rate-of-reaction.q036"],
};

describe("Try this experiment, question by question", () => {
  const questions = [...getContentIndex().questionById.values()];
  for (const [id, expected] of Object.entries(MATCHES)) {
    it(id, () => {
      const found = questions.filter((q) => labMatchesQuestion(getLab(id)!, q)).map((q) => q.id.split(".").slice(-2).join("."));
      expect(found.sort()).toEqual(expected);
    });
  }
});

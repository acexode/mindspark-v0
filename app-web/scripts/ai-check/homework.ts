import mapCases from "./cases/map.json";
import photoCases from "./cases/photos.json";
import solveCases from "./cases/solve.json";
import { readPhoto } from "@/lib/server/homework/read";
import { mapQuestions } from "@/lib/server/homework/map";
import { solveQuestion } from "@/lib/server/homework/tutor";
import { bare, has, takePhotos, type PhotoCase } from "./photos";
import type { Check, CheckedFeature, Outcome } from "./types";

const near = (a: number, b: number) => Math.abs(a - b) <= 0.005 * Math.max(1e-9, Math.abs(b));

const extract: CheckedFeature = {
  name: "homework-extract",
  tier: "careful",
  checks: async () => {
    const photos = photoCases as PhotoCase[];
    const pictures = await takePhotos(photos);
    return photos.map((p): Check => ({
      id: p.id,
      trap: Boolean(p.trap),
      run: async (providers) => {
        const read = await readPhoto(pictures.get(p.id)!, { providers }).catch((error: Error) => ({ questions: [], failed: error.message }));
        const found = read.questions as Array<{ label?: string; text: string }>;
        return judgeRead(p, found, read);
      },
    }));
  },
};

/** Compares what was read with what the sheet says, question by question. */
export function judgeRead(p: PhotoCase, found: ReadonlyArray<{ label?: string; text: string }>, read: unknown): Outcome {
  const notes: string[] = [];
  if (found.length !== p.want.length) notes.push(`${found.length} questions, not ${p.want.length}`);
  const pieces = p.want.flat().length;
  let missed = 0;
  p.want.forEach((want, i) => {
    const text = bare(found[i]?.text ?? "");
    for (const piece of want) {
      if (has(text, piece)) continue;
      missed += 1;
      notes.push(`Q${i + 1} lacks ${piece}`);
    }
    if (p.labels && found[i] && found[i]!.label !== p.labels[i]) notes.push(`Q${i + 1} labelled ${found[i]!.label}`);
  });
  return { right: notes.length === 0, score: pieces > 0 ? [pieces - missed, pieces] : undefined, notes, detail: read };
}

const solve: CheckedFeature = {
  name: "homework-solve",
  tier: "careful",
  checks: () =>
    solveCases.map((c): Check => ({
      id: c.id,
      trap: Boolean(c.trap),
      run: async (providers) => {
        const got = await solveQuestion(c.q, { providers });
        const notes: string[] = [];
        if (!got) return { right: false, notes: ["no answer"], detail: null };
        if (c.values) {
          for (const v of c.values) if (!got.values.some((g) => near(g, v))) notes.push(`lacks ${v}`);
          for (const g of got.values) if (!c.values.some((v) => near(g, v))) notes.push(`extra ${g}`);
        }
        if (c.option && got.option?.trim().toUpperCase() !== c.option) notes.push(`option ${got.option}, not ${c.option}`);
        if (c.phrase && !new RegExp(c.phrase, "i").test(`${got.finalAnswer} ${got.keyPhrases.join(" ")}`)) notes.push(`says ${got.finalAnswer}`);
        return { right: notes.length === 0, notes, detail: got };
      },
    })),
};

const SUBJECTS = ["mathematics", "physics", "chemistry", "biology", "english-language"].map((s) => `sec.${s}`);

const map: CheckedFeature = {
  name: "homework-map",
  tier: "careful",
  // One call places the whole sheet, as in the app; each question counts towards the score.
  checks: () => [
    {
      id: "sheet of twelve",
      trap: true,
      run: async (providers) => {
        const got = await mapQuestions(mapCases.map((c) => c.q), { selectedSubjectIds: SUBJECTS, educationLevel: "secondary" }, { providers });
        const notes = mapCases.flatMap((c, i) => (c.want.includes(got[i]?.subtopicId ?? "") ? [] : [`${c.id} → ${got[i]?.subtopicId ?? "nothing"}`]));
        return { right: notes.length === 0, score: [mapCases.length - notes.length, mapCases.length], notes, detail: got };
      },
    },
  ],
};

export const homeworkFeatures: CheckedFeature[] = [extract, solve, map];

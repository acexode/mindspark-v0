import type { Curriculum } from "@/lib/domain/student/curriculum";

/**
 * What a prompt says about the student's exam and world when they follow Cambridge IGCSE. Every prompt that names
 * Nigeria, WAEC or naira for other students uses these words for an IGCSE student instead.
 */
export const IGCSE_VOICE =
  "The student is preparing for Cambridge IGCSE exams (the Extended course in maths) and may live in any country. Use international examples: metric units, dollars if money is needed, names and places from around the world. In maths, show the working line by line, because the exam gives method marks for it, and give an answer that is not exact to 3 significant figures (angles in degrees to 1 decimal place) unless the question says otherwise.";

/** One of two wordings, by curriculum. Without a curriculum it is the wording every other student has always had. */
export const byCurriculum = <T>(curriculum: Curriculum | undefined, usual: T, igcse: T): T => (curriculum === "igcse" ? igcse : usual);

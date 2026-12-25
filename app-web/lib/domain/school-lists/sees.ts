import type { SchoolSight } from "@/lib/domain/schools/sight";

/**
 * What staff can see, in the words a student reads before agreeing and on "Who can see my work". One line for each thing
 * lib/domain/schools/sight.ts allows, so the page and the rule can be checked against each other (school-lists.test.ts).
 */
export type StaffJob = "teacher" | "class-teacher" | "admin";
export const JOB_WORDS: Record<StaffJob, string> = { teacher: "Teaches you", "class-teacher": "Your class teacher", admin: "Runs the school's account" };

export const SEES: Record<StaffJob, ReadonlyArray<{ sight: SchoolSight; words: string }>> = {
  teacher: [
    { sight: "tests", words: "Your results in the tests they set your class" },
    { sight: "topics", words: "How well you know each topic in their subject, and no other subject" },
    { sight: "patterns", words: "Mistakes many in the class make, as a count with no names" },
    { sight: "marks", words: "Your school marks in their subject, which they enter" },
  ],
  "class-teacher": [
    { sight: "list", words: "Your name on the class list, and whether you've logged in" },
    { sight: "tests", words: "Your class test results in every subject" },
    { sight: "topics", words: "How well the class knows each subject, as one figure for everyone" },
    { sight: "exams", words: "How ready you are for your final exams, in the exam classes" },
    { sight: "marks", words: "Your school marks in every subject" },
    { sight: "results", words: "Your report sheet each term, with the comment they write" },
    { sight: "register", words: "Which days you were in school" },
  ],
  admin: [
    { sight: "list", words: "Your name, class and admission number, whether you've logged in, and any parent linked with the school's code" },
    { sight: "whole-school", words: "Totals for each class, with nobody's name beside them" },
    { sight: "marks", words: "Your school marks in every subject" },
    { sight: "results", words: "Your report sheet each term" },
    { sight: "register", words: "Which days you were in school" },
  ],
};

export const NEVER = ["What you ask the tutor", "Your homework and your interviews", "Your notes, boards and study materials", "Your mistakes notebook"] as const;

export const JOB_TITLES: Record<StaffJob, string> = { teacher: "Teachers of your subjects", "class-teacher": "Your class teacher", admin: "The school's administrators" };

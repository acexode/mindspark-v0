import { z } from "zod";
import { academicsSchema, termResultsSchema } from "@/lib/domain/academic-planning/schema";
import { readIgcseState } from "@/lib/domain/igcse/state";
import { readMisconceptionMap } from "@/lib/domain/misconceptions/summary";
import { readPlacement } from "@/lib/domain/placement/state";
import type { StudentProfile } from "@/lib/domain/student/types";

/**
 * The student profile as an imported file may carry it. A file is `unknown` until this passes: the fields pages
 * read directly are checked strictly; the later, optional parts (UTME, WAEC/NECO, planner, notebook…) only have to be
 * plain objects, since each of their readers already copes with an older or partial shape. Every map and list has a
 * ceiling far above any real student's, so a forged file cannot make a profile too big to load.
 */
const id = z.string().min(1).max(200);
const iso = z.string().min(10).max(40);
const shortText = (max: number) => z.string().max(max);
const count = z.number().int().nonnegative().max(10_000_000);
const MAP = 20_000;

/** A record with at most `max` keys. */
function boundedRecord<T extends z.ZodTypeAny>(value: T, max = MAP) {
  return z.record(z.string().max(200), value).refine((r) => Object.keys(r).length <= max, "too many entries");
}

const masteryRecord = z.object({
  subtopicId: id,
  score: z.number().min(0).max(100),
  state: z.enum(["not_started", "exploring", "developing", "proficient", "mastered"]),
  evidenceCount: count,
  lastPractisedAt: iso.nullable(),
  returnBy: z.string().max(10).optional(),
});

const day = z.object({ answered: count, correct: count, lessons: count });

/** Optional state blocks: a plain object of bounded size, read by code that already tolerates partial shapes. */
const block = z.record(z.string(), z.unknown()).refine((value) => JSON.stringify(value).length <= 5_000_000, "too large");

const school = z.object({ name: shortText(80), logo: z.string().max(160_000).optional() });

export const profileSchema = z.object({
  preferredName: shortText(80),
  ageBand: z.enum(["12-13", "14-16", "17-20", "21+"]),
  educationLevel: z.enum(["secondary", "undergraduate"]),
  classLevel: shortText(20),
  institution: shortText(200).optional(),
  programme: shortText(200).optional(),
  programmeId: shortText(200).optional(),
  currentSemester: z.union([z.literal(1), z.literal(2)]).optional(),
  examTargets: z.array(z.enum(["WAEC", "NECO", "JAMB", "IGCSE", "none"])).max(5),
  selectedSubjectIds: z.array(id).max(200),
  goal: z.enum(["foundations", "school", "exam", "research"]),
  onboarded: z.boolean(),
  xp: count,
  streak: count,
  lastActiveDate: z.string().max(40).nullable(),
  mastery: boundedRecord(masteryRecord),
  lastVisited: boundedRecord(id, 500),
  topicPracticeBest: boundedRecord(z.number().min(0).max(100)).default({}),
  answeredQuestionIds: boundedRecord(z.array(id).max(5_000)).default({}),
  visitedSubtopicIds: boundedRecord(iso).default({}),
  studyMinutes: boundedRecord(z.number().nonnegative().max(10_000_000), 500).default({}),
  lastStudiedAt: boundedRecord(iso, 500).default({}),
  activity: boundedRecord(day, 5_000).default({}),
  accessibilityPreferences: z.object({
    dyslexiaFriendlyFont: z.boolean(),
    reducedMotion: z.boolean(),
    highContrast: z.boolean(),
    textScale: z.number().min(0.5).max(2),
    readAloud: z.boolean().default(true),
  }),
  preferences: z.object({ askConfidence: z.boolean().optional() }).optional(),
  utme: block.optional(),
  mistakes: block.optional(),
  planner: block.optional(),
  ssce: block.optional(),
  school: school.optional(),
  teachBack: block.optional(),
  imports: z
    .array(z.object({ at: iso, exportedAt: iso, appVersion: shortText(40), answers: count }))
    .max(50)
    .optional(),
  memory: block.optional(),
  // Added in format version 2. Checked strictly: the GPA and results pages read them as they are.
  academics: academicsSchema.optional(),
  termResults: termResultsSchema.optional(),
  // Added in format version 3. Each entry is checked, and one that does not parse is dropped, not stored.
  misconceptions: block.optional().transform((value) => (value === undefined ? undefined : readMisconceptionMap(value))),
  // Also added in format version 3: the virtual lab's experiments in progress and finished attempts.
  labs: block.optional(),
  // Added in format version 4: real-world challenges in progress and finished runs.
  challenges: block.optional(),
  // Added in format version 4: the Arena's ratings, personal bests, weekly cards and recent matches.
  arena: block.optional(),
  // Added in format version 5: construction tasks finished on the board.
  constructions: block.optional(),
  // Added in format version 7: the placement check. Checked by subject; an entry that does not parse is dropped.
  placement: block.optional().transform((value) => (value === undefined ? undefined : readPlacement(value))),
  // Added in format version 10: IGCSE papers taken and written questions practised. Read through `readIgcseState`.
  igcse: block.optional().transform((value) => (value === undefined ? undefined : readIgcseState(value))),
});

/**
 * The parsed profile, typed as the app's own. The optional blocks are only checked as objects (see above), so this
 * is the one cast in the import path, and it is documented here rather than scattered.
 */
export function asStudentProfile(parsed: z.infer<typeof profileSchema>): StudentProfile {
  return parsed as unknown as StudentProfile;
}

/**
 * The placement check for JSS2 and JSS3: a few questions per subject that say where a student should start.
 *
 * A subject is a set of tracks, one per topic. A track lists the topic's subtopics the student's class can see, earliest
 * class first. The check looks for the point on each track where what the student knows gives way to what is new.
 * Everything here is a starting point, never a mark: nothing in this folder touches mastery, XP or completion.
 */
export type PlacementOutcome = "right" | "wrong" | "not-learnt";

export interface PlacementAnswer {
  /** Question id. */
  q: string;
  /** Subtopic id. */
  sub: string;
  outcome: PlacementOutcome;
}

/** A check in progress. The seed is chosen on the server; the seed and the answers decide every question. */
export interface PlacementSitting {
  seed: string;
  classLevel: string;
  startedAt: string;
  answers: PlacementAnswer[];
}

export interface PlacementResult {
  at: string;
  classLevel: string;
  answers: PlacementAnswer[];
  /** Subtopics before the starting points: open, not asked for again, and never counted as studied or mastered. */
  pastSubtopicIds: string[];
  /** Topics the check opened, whatever the usual order says. */
  openTopicIds: string[];
}

export interface SubjectPlacement {
  sitting?: PlacementSitting;
  result?: PlacementResult;
  /** "Start from the beginning": not offered again in this class. */
  declined?: { classLevel: string; at: string };
}

/** Kept on the profile by subject id. */
export type PlacementState = Record<string, SubjectPlacement>;

export interface TrackStop {
  subtopicId: string;
  name: string;
  /** 0 for the student's own class, -1 for the class before, and so on. */
  band: number;
  /** Whether the bank has questions the check can use here. */
  askable: boolean;
  /** Its questions are all about a passage: they are asked two or three together, and at most once in a check. */
  passage?: boolean;
}

export interface PlacementTrack {
  topicId: string;
  topicName: string;
  stops: TrackStop[];
}

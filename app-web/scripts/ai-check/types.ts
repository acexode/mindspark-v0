import type { ModelTier, TutorProvider } from "@/lib/server/ai/providers";

/** What one attempt at a case came to. `right` is null when only a person can judge it: read the detail. */
export interface Outcome {
  right: boolean | null;
  /** What was got right and out of how many, when a case has several things to get right. */
  score?: [number, number];
  /** Short reasons, for the printed line. */
  notes: string[];
  /** The whole reply, for reading. */
  detail: unknown;
  /** Milliseconds to the first word, for a streamed reply. */
  firstWordMs?: number;
}

export interface Check {
  id: string;
  /** Has a deliberate mistake or trap in it. */
  trap: boolean;
  run: (providers: TutorProvider[]) => Promise<Outcome>;
}

export interface CheckedFeature {
  name: string;
  /** Which of the app's models it is asked on, as in the app. */
  tier: ModelTier;
  checks: () => Promise<Check[]> | Check[];
}

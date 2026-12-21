/**
 * One store's part in deleting a student. Every store that keeps anything under a profile id provides one of these,
 * and `deleteEverything()` (./index.ts) runs them all; `tests/guards/erasure-coverage.test.ts` fails when a table,
 * a session store or a persisting module is not covered, so a future store cannot be forgotten.
 */
export interface ProfileEraser {
  /** Stable name, for the guard test and for errors. Never shown to students. */
  name: string;
  /** In plain words, what this store holds (for the report and the privacy notice's review). */
  holdsWhat: string;
  /** Database tables this eraser empties for the profile (SQL names). The guard checks every table is claimed. */
  tables: readonly string[];
  /** Removes everything this store has for the profile. Idempotent: erasing nothing is not an error. */
  erase(profileId: string): Promise<void>;
  /** True while anything for the profile remains. Used by tests and to confirm a deletion. */
  holds(profileId: string): Promise<boolean>;
}

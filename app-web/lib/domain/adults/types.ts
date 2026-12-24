/**
 * An adult: someone who works at a school, has children on Mindspark, or both. One person, one account. An adult has no
 * student profile, so every student page, route and action finds nobody (`currentProfileId`).
 *
 * What they may do is not written here. A school's staff list says where they work (lib/server/schools/access.ts) and
 * the guardian links say whose parent they are (lib/server/adults/access.ts), looked up each time, so taking someone
 * off a list ends what they can see at once.
 */
export interface Adult {
  /** The account's profile id. No profile is stored under it. */
  id: string;
  /** What students, colleagues and children see, e.g. "Mrs Adeyemi". */
  name: string;
  /** Typed by teachers who joined before schools existed. A school account's own name is used where there is one. */
  school?: string;
  /** A country code from content/countries. Missing means Nigeria: everyone before round 17. */
  country?: string;
  /** Runs Mindspark: may approve schools. Set only by `npm run owner`, on the server. */
  owner?: true;
  /** The privacy notice they agreed to. */
  consent: { at: string; noticeVersion: string };
  createdAt: string;
}

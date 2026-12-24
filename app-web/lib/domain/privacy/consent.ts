import type { EducationLevel } from "@/lib/domain/student/types";

/**
 * Agreement to the privacy notice, kept on the profile. Every secondary student is treated as under 18, so their
 * sign-up also records that a parent or guardian knows (the student's word: we ask for no parent details, to keep
 * as little as we can). University students agree to the notice only.
 */
export interface ConsentRecord {
  /** When the student agreed (server time). */
  at: string;
  /** The notice version they read (`version` in content/legal/privacy-notice.json). */
  noticeVersion: string;
  /** True when the student confirmed a parent or guardian knows and has read the notice. */
  guardianAware: boolean;
  /** Where it was given: at sign-up, or on the page shown to an existing account. */
  via: "signup" | "interstitial";
}

export interface ConsentInput {
  level: EducationLevel;
  agreedToNotice: boolean;
  guardianAware: boolean;
  /** A linked parent has agreed to this notice in their own name, so the student isn't asked to vouch for one. */
  parentAgreed?: boolean;
}

export type ConsentErrors = Partial<Record<"notice" | "guardian", string>>;

export const CONSENT_MESSAGES = {
  notice: "Please read the privacy notice and tick the box to continue.",
  guardian: "A parent or guardian needs to know you're using Mindspark. Show them the privacy notice, then tick the box.",
} as const;

/** Secondary students need both boxes; university students only the notice. */
export function consentErrors(input: ConsentInput): ConsentErrors {
  const errors: ConsentErrors = {};
  if (!input.agreedToNotice) errors.notice = CONSENT_MESSAGES.notice;
  if (input.level === "secondary" && !input.guardianAware && !input.parentAgreed) errors.guardian = CONSENT_MESSAGES.guardian;
  return errors;
}

export function consentRecord(input: ConsentInput, noticeVersion: string, via: ConsentRecord["via"], now: Date): ConsentRecord {
  return { at: now.toISOString(), noticeVersion, guardianAware: input.level === "secondary" ? input.guardianAware : false, via };
}

/**
 * An account must (re)agree when it never has, or when the notice has changed since. Versions are ISO dates, so a
 * plain comparison orders them. A secondary record without the guardian box does not count,
 * unless a linked parent has agreed themselves.
 */
export function needsConsent(record: ConsentRecord | undefined, level: EducationLevel, currentVersion: string, parentAgreed = false): boolean {
  if (!record) return true;
  if (record.noticeVersion < currentVersion) return true;
  return level === "secondary" && !record.guardianAware && !parentAgreed;
}

/** Where the notice page may send a student on: only our own starting points, never a URL from the query. */
export function safeNextPath(value: unknown): "/home" | "/onboarding" | "/teach" {
  return value === "/onboarding" || value === "/teach" ? value : "/home";
}

import { textProblem, tidy } from "@/lib/domain/classes/words";
import type { SchoolLetterhead } from "@/lib/domain/school-results/types";

/** What a school adds under its name on report sheets. All of it is optional; its name, town and logo are always there. */
export const LETTERHEAD_LIMITS = { motto: 70, address: 90, email: 80 } as const;
export type LetterheadErrors = Partial<Record<"motto" | "address" | "email", string>>;
const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/;

/** `phone`: the school's own number, when it wants it printed. */
export function readLetterhead(raw: { motto: unknown; address: unknown; email: unknown }, phone: string | null): SchoolLetterhead {
  const text = { motto: tidy(raw.motto), address: tidy(raw.address), email: tidy(raw.email) };
  return { ...Object.fromEntries(Object.entries(text).filter(([, v]) => v)), ...(phone ? { phone } : {}) };
}

export function letterheadErrors({ motto, address, email }: SchoolLetterhead): LetterheadErrors {
  const errors: LetterheadErrors = {};
  const words = motto ? textProblem(motto, "The motto", LETTERHEAD_LIMITS.motto) : null;
  if (words) errors.motto = words;
  const place = address ? textProblem(address, "The address", LETTERHEAD_LIMITS.address) : null;
  if (place) errors.address = place;
  if (email && (email.length > LETTERHEAD_LIMITS.email || !EMAIL.test(email))) errors.email = "Write it like office@school.com.";
  return errors;
}

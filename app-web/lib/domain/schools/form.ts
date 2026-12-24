import type { Country } from "@/lib/content/country-schema";
import { LIMITS, textProblem, tidy } from "@/lib/domain/classes/words";

/** What someone types about a school, at sign-up and later in its settings. */
export interface SchoolDetails {
  name: string;
  region: string;
  town: string;
  phone: string;
}
export type SchoolDetailErrors = Partial<Record<keyof SchoolDetails, string>>;

export const MAX_TOWN = 60;
export const MAX_ROLE = 40;

/** A number we can phone, written any way people write them. Null when it is one. */
export function phoneProblem(raw: string, { dialling }: Pick<Country, "dialling">): string | null {
  const text = raw.trim();
  if (!text) return "Enter the school's phone number. We call it before we approve the school.";
  const example = `Write it like ${dialling.example}.`;
  if (!/^[\d\s+().-]+$/.test(text)) return `That doesn't look like a phone number. ${example}`;
  const code = dialling.code.slice(1);
  const [fewest, most] = dialling.digits;
  let digits = text.replace(/\D/g, "");
  if (text.startsWith("+") && !digits.startsWith(code)) return `Use a number in the school's own country. ${example}`;
  if (digits.startsWith(code) && digits.length > most) digits = digits.slice(code.length);
  return digits.length < fewest || digits.length > most ? `That number is too ${digits.length < fewest ? "short" : "long"}. ${example}` : null;
}

export function readSchoolDetails(raw: Record<keyof SchoolDetails, unknown>): SchoolDetails {
  return { name: tidy(raw.name), region: tidy(raw.region), town: tidy(raw.town), phone: tidy(raw.phone).slice(0, 30) };
}

export function schoolDetailErrors(details: SchoolDetails, country: Pick<Country, "dialling" | "region">): SchoolDetailErrors {
  const errors: SchoolDetailErrors = {};
  const name = details.name ? textProblem(details.name, "The school's name", LIMITS.school, 3) : "Enter the school's name.";
  if (name) errors.name = name;
  if (!country.region.names.includes(details.region)) errors.region = "Choose one from the list.";
  const town = details.town ? textProblem(details.town, "The town", MAX_TOWN) : "Enter the town.";
  if (town) errors.town = town;
  const phone = phoneProblem(details.phone, country);
  if (phone) errors.phone = phone;
  return errors;
}

/** "Principal", "Head of ICT". */
export const roleProblem = (role: string) => (role ? textProblem(role, "Your job at the school", MAX_ROLE) : "Say what you do there.");

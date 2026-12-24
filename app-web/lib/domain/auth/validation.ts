/** Pure sign-up and log-in rules, shared by the forms (instant hints) and the server actions (the authority). */
import { LIMITS, textProblem, tidy } from "@/lib/domain/classes/words";
import { CONSENT_MESSAGES } from "@/lib/domain/privacy/consent";
import { isCommonPassword } from "./common-passwords";

export type AccountLevel = "secondary" | "undergraduate";

/**
 * Who an account belongs to. Every account made before teachers existed is a student's. A "teacher" signed up as one
 * before schools existed: an adult whose own classes go on working. Everyone since is an "adult", and what they may do
 * comes from their school and their children (lib/domain/adults).
 */
export type AccountRole = "student" | "teacher" | "adult";

/** An adult's account, of either age. Ask this, not the role: most of what matters is the same for both. */
export const isAdultRole = (role: AccountRole): boolean => role !== "student";

export const readRole = (stored: unknown): AccountRole => (stored === "teacher" || stored === "adult" ? stored : "student");

/** How someone signs in: secondary students with a username (many have no email), university students with email. */
export type SignInKind = "username" | "email";

export interface SignUpInput {
  name: string;
  level: string;
  /** Read when the level is secondary. */
  username?: string;
  /** Read when the level is undergraduate. */
  email?: string;
  password: string;
  /** Read the privacy notice and agrees to use Mindspark for their own learning. */
  terms: boolean;
  /** Secondary only (all treated as under 18): a parent or guardian knows and has read the notice. */
  guardian?: boolean;
}

export type SignUpField = "name" | "username" | "email" | "password" | "level" | "terms" | "guardian";
export type SignUpErrors = Partial<Record<SignUpField, string>>;

export const MIN_PASSWORD_LENGTH = 8;
/** Long passphrases are welcome; this only stops absurd inputs from costing hashing time. */
export const MAX_PASSWORD_LENGTH = 128;
export const MIN_USERNAME_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 30;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME = /^[a-z0-9._]+$/;
/** Our never-mailed placeholder addresses use this domain; nobody may sign up with one. */
const RESERVED_EMAIL = /\.invalid$/;

export function normaliseEmail(value: string): string {
  return value.trim().toLowerCase();
}

/** Usernames are case-blind: "Ada.Obi" and "ada.obi" are the same person. */
export function normaliseUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function isAccountLevel(value: string): value is AccountLevel {
  return value === "secondary" || value === "undergraduate";
}

export function signInKindFor(level: AccountLevel): SignInKind {
  return level === "secondary" ? "username" : "email";
}

/** A log-in field may hold either; an @ means an email. */
export function signInKindOf(identifier: string): SignInKind {
  return identifier.includes("@") ? "email" : "username";
}

export function usernameError(raw: string): string | undefined {
  const username = normaliseUsername(raw);
  if (username.length === 0) return "Choose a username. You will use it to log in.";
  if (username.length < MIN_USERNAME_LENGTH || username.length > MAX_USERNAME_LENGTH) {
    return `Use ${MIN_USERNAME_LENGTH} to ${MAX_USERNAME_LENGTH} letters or numbers.`;
  }
  if (!USERNAME.test(username)) return "Use only letters, numbers, dots and underscores. No spaces.";
  return undefined;
}

export function emailError(raw: string): string | undefined {
  const email = normaliseEmail(raw);
  if (!EMAIL.test(email) || RESERVED_EMAIL.test(email)) return "Enter a valid email address.";
  return undefined;
}

/** Length and the common-password list are the only rules: no "add a symbol" puzzles. */
export function passwordError(password: string, identifier?: string): string | undefined {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (password.length > MAX_PASSWORD_LENGTH) return `Use at most ${MAX_PASSWORD_LENGTH} characters.`;
  if (isCommonPassword(password)) return "That password is too easy to guess. Try a short phrase you will remember.";
  if (identifier && password.trim().toLowerCase() === identifier.trim().toLowerCase()) {
    return "Don't use your username as your password.";
  }
  return undefined;
}

export interface TeacherSignUpInput {
  name: string;
  school: string;
  /** A username or an email: teachers may have either. */
  identifier: string;
  password: string;
  terms: boolean;
}

export type TeacherSignUpErrors = Partial<Record<"name" | "school" | "identifier" | "password" | "terms", string>>;

export function validateTeacherSignUp(input: TeacherSignUpInput): TeacherSignUpErrors {
  const errors: TeacherSignUpErrors = {};
  const name = textProblem(tidy(input.name), "Your name", LIMITS.teacherName);
  if (name) errors.name = name;
  const school = tidy(input.school);
  const schoolProblem = school ? textProblem(school, "The school name", LIMITS.school) : null;
  if (schoolProblem) errors.school = schoolProblem;
  const identifier = input.identifier.trim();
  const problem = !identifier ? "Enter a username or an email. You will use it to log in." : signInKindOf(identifier) === "email" ? emailError(identifier) : usernameError(identifier);
  if (problem) errors.identifier = problem;
  const password = passwordError(input.password, identifier || undefined);
  if (password) errors.password = password;
  if (!input.terms) errors.terms = "Please read the privacy notice and tick the box to continue.";
  return errors;
}

export function validateSignUp(input: SignUpInput): SignUpErrors {
  const errors: SignUpErrors = {};
  if (input.name.trim().length < 2) errors.name = "Enter the name you want us to call you.";
  if (!isAccountLevel(input.level)) {
    errors.level = "Choose how you study.";
  } else if (input.level === "secondary") {
    const problem = usernameError(input.username ?? "");
    if (problem) errors.username = problem;
  } else {
    const problem = emailError(input.email ?? "");
    if (problem) errors.email = problem;
  }
  const identifier = input.level === "secondary" ? input.username : undefined;
  const password = passwordError(input.password, identifier);
  if (password) errors.password = password;
  if (!input.terms) errors.terms = CONSENT_MESSAGES.notice;
  if (input.level === "secondary" && !input.guardian) errors.guardian = CONSENT_MESSAGES.guardian;
  return errors;
}

/** 0 (empty) to 4. A hint for the meter, not a gate: length is the only hard rule. */
export function passwordStrength(password: string): 0 | 1 | 2 | 3 | 4 {
  if (password.length === 0) return 0;
  let score = 0;
  if (password.length >= MIN_PASSWORD_LENGTH) score++;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password) && /[A-Za-z]/.test(password)) score++;
  return Math.max(1, Math.min(4, score)) as 1 | 2 | 3 | 4;
}

export function strengthLabel(strength: number): string {
  return ["", "Weak", "Fair", "Good", "Strong"][strength] ?? "";
}

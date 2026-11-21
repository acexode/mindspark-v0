/** Pure sign-up and log-in rules, shared by the forms (instant hints) and the server actions (the authority). */

export type AccountLevel = "secondary" | "undergraduate";

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
  level: string;
  terms: boolean;
}

export type SignUpField = "name" | "email" | "password" | "level" | "terms";
export type SignUpErrors = Partial<Record<SignUpField, string>>;

export const MIN_PASSWORD_LENGTH = 8;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normaliseEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isAccountLevel(value: string): value is AccountLevel {
  return value === "secondary" || value === "undergraduate";
}

export function validateSignUp(input: SignUpInput): SignUpErrors {
  const errors: SignUpErrors = {};
  if (input.name.trim().length < 2) errors.name = "Enter the name you want us to call you.";
  if (!EMAIL.test(normaliseEmail(input.email))) errors.email = "Enter a valid email address.";
  if (input.password.length < MIN_PASSWORD_LENGTH) errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (!isAccountLevel(input.level)) errors.level = "Choose how you study.";
  if (!input.terms) errors.terms = "Please accept the terms to continue.";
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

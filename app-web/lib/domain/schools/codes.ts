import type { InviteGrant } from "./types";

/**
 * One-use codes for joining a school's staff, linking a student's account and linking a parent. Same letters as class
 * codes (nothing that looks or sounds like something else), but longer: these open more than a class, so they have to
 * be out of reach of guessing even before tries are counted.
 */
const ALPHABET = "CFHKMRWXY234679";
export const INVITE_LENGTH = 10;
const INVITE = new RegExp(`^[${ALPHABET}]{${INVITE_LENGTH}}$`);

const HOUR = 60 * 60 * 1000;
export const INVITE_LASTS: Readonly<Record<InviteGrant["kind"], number>> = {
  staff: 7 * 24 * HOUR,
  /** A slip is printed for a whole class and handed out over days. */
  student: 60 * 24 * HOUR,
  guardian: 48 * HOUR,
};
/** A parent's code printed on a school's slip travels home in a school bag, so it lasts as long as the slip. */
export const GUARDIAN_SLIP_LASTS = INVITE_LASTS.student;

export function newInviteCode(pick: (n: number) => number): string {
  let code = "";
  while (code.length < INVITE_LENGTH) {
    const next = ALPHABET[pick(ALPHABET.length)]!;
    if (!code.endsWith(next)) code += next;
  }
  return code;
}

export function readInviteCode(raw: string): string | null {
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return INVITE.test(code) ? code : null;
}

/** In fives: "KHM4R 7WXYF". */
export const showInviteCode = (code: string): string => `${code.slice(0, 5)} ${code.slice(5)}`;

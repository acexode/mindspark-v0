import { readCode } from "@/lib/domain/arena-live/names";
import { readClassCode, showClassCode } from "@/lib/domain/classes/code";
import { readInviteCode, showInviteCode as showOneUse } from "@/lib/domain/schools/codes";

/**
 * What a joining link or QR code points at: a live Arena room, a teacher's class, or one of the one-use codes for schools
 * and parents (lib/server/schools/invites.ts): "staff" to work at a school, "school" for a student to be linked to their
 * place on a school's list, "family" to be linked to a child.
 */
const STUDENT_KINDS = ["room", "class", "school"] as const;
const ADULT_KINDS = ["staff", "family"] as const;
export type InviteKind = (typeof STUDENT_KINDS)[number] | (typeof ADULT_KINDS)[number];
export const isInviteKind = (kind: string): kind is InviteKind => ([...STUDENT_KINDS, ...ADULT_KINDS] as string[]).includes(kind);
/** For an adult: a student who opens one is told so, and an adult who opens a student's likewise. */
export const isForAdults = ({ kind }: Pick<Invite, "kind">) => (ADULT_KINDS as readonly string[]).includes(kind);

export interface Invite {
  kind: InviteKind;
  /** Tidied and well formed. Whether there is such a room or class is for the page it opens to say. */
  code: string;
}

const READERS: Record<InviteKind, (raw: string) => string | null> = { room: readCode, class: readClassCode, school: readInviteCode, staff: readInviteCode, family: readInviteCode };

export function readInvite(kind: string, raw: string): Invite | null {
  if (!isInviteKind(kind)) return null;
  const code = READERS[kind](raw);
  return code ? { kind, code } : null;
}

/** The address in the QR code. Short, because every few letters make the squares smaller. */
export const invitePath = ({ kind, code }: Invite) => `/join/${kind}/${code}`;

/** The page that says what it is and asks. Opening it joins nothing. */
export const confirmPath = ({ kind, code }: Invite) =>
  ({ room: `/arena/live/${code}`, class: `/classes/join?code=${code}`, school: `/my-school/join?code=${code}`, staff: `/invited/staff?code=${code}`, family: `/invited/family?code=${code}` })[kind];

export const showInviteCode = ({ kind, code }: Invite) => (kind === "room" ? code : kind === "class" ? showClassCode(code) : showOneUse(code));

/** How an invitation is kept in a cookie while someone signs in, and read back. */
export const packInvite = ({ kind, code }: Invite) => `${kind}.${code}`;
export function unpackInvite(value: string | null | undefined): Invite | null {
  const [kind, code, ...rest] = (value ?? "").split(".");
  return kind && code && rest.length === 0 ? readInvite(kind, code) : null;
}

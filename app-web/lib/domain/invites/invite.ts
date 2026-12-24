import { readCode } from "@/lib/domain/arena-live/names";
import { readClassCode, showClassCode } from "@/lib/domain/classes/code";

/** What a joining link or QR code points at: a live Arena room, or a teacher's class. */
export type InviteKind = "room" | "class";

export interface Invite {
  kind: InviteKind;
  /** Tidied and well formed. Whether there is such a room or class is for the page it opens to say. */
  code: string;
}

const READERS: Record<InviteKind, (raw: string) => string | null> = { room: readCode, class: readClassCode };

export function readInvite(kind: string, raw: string): Invite | null {
  if (kind !== "room" && kind !== "class") return null;
  const code = READERS[kind](raw);
  return code ? { kind, code } : null;
}

/** The address in the QR code. Short, because every few letters make the squares smaller. */
export const invitePath = ({ kind, code }: Invite) => `/join/${kind}/${code}`;

/** The page that says what it is and asks. Opening it joins nothing. */
export const confirmPath = ({ kind, code }: Invite) => (kind === "room" ? `/arena/live/${code}` : `/classes/join?code=${code}`);

export const showInviteCode = ({ kind, code }: Invite) => (kind === "class" ? showClassCode(code) : code);

/** How an invitation is kept in a cookie while someone signs in, and read back. */
export const packInvite = ({ kind, code }: Invite) => `${kind}.${code}`;
export function unpackInvite(value: string | null | undefined): Invite | null {
  const [kind, code, ...rest] = (value ?? "").split(".");
  return kind && code && rest.length === 0 ? readInvite(kind, code) : null;
}

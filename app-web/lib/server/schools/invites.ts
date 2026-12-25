import { createHash, randomInt } from "node:crypto";
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import { signInAttemptKey } from "@/lib/domain/auth/rate-limit";
import { INVITE_LASTS, newInviteCode, readInviteCode } from "@/lib/domain/schools/codes";
import type { InviteCode, InviteGrant } from "@/lib/domain/schools/types";
import { allowSignInAttempt } from "@/lib/server/auth/attempt-store";
import { getDb } from "@/lib/server/db/client";
import { inviteCodes } from "@/lib/server/db/schema";
import { toInvite } from "./rows";

/** Only this is kept, so reading the table gives nobody a way in. The codes are long and random, so a plain hash is enough. */
const hashOf = (code: string) => createHash("sha256").update(`mindspark-invite:${code}`).digest("hex");

export interface NewInvite {
  grant: InviteGrant;
  createdBy: string;
  schoolId?: string;
  /** Guardian codes: whose parent the user of the code becomes. */
  childId?: string;
  lastsMs?: number;
}

/** Makes a one-use code. This is the only time it can be read: show it or print it now. */
export async function createInvite({ grant, lastsMs = INVITE_LASTS[grant.kind], ...rest }: NewInvite, now = Date.now()): Promise<{ id: string; code: string; expiresAt: string }> {
  const id = crypto.randomUUID();
  const code = newInviteCode((n) => randomInt(n));
  const expiresAt = new Date(now + lastsMs).toISOString();
  await sweepInvites(now);
  await (await getDb()).insert(inviteCodes).values({ id, kind: grant.kind, codeHash: hashOf(code), grant, expiresAt, ...rest });
  return { id, code, expiresAt };
}

const usable = (kind: InviteGrant["kind"], code: string, now: number) =>
  and(eq(inviteCodes.kind, kind), eq(inviteCodes.codeHash, hashOf(code)), isNull(inviteCodes.usedAt), gt(inviteCodes.expiresAt, new Date(now).toISOString()));

export type InviteLook = { ok: true; invite: InviteCode; code: string } | { ok: false; message: string };

/**
 * What a code is for, without using it. Tries are counted for `who` (a profile id, or an address when nobody is signed
 * in). A code that was used, ran out or never existed gets the same answer.
 */
export async function lookAtInvite(kind: InviteGrant["kind"], raw: string, who: string, now = Date.now()): Promise<InviteLook> {
  if (!(await allowSignInAttempt(signInAttemptKey("invite", who)))) return { ok: false, message: "That's a lot of tries. Wait a minute, then try again." };
  const code = readInviteCode(raw);
  const [row] = code ? await (await getDb()).select().from(inviteCodes).where(usable(kind, code, now)) : [];
  if (!code || !row) return { ok: false, message: "That code doesn't work. It may have been used already or run out. Ask for a new one." };
  return { ok: true, invite: toInvite(row), code };
}

/** Uses a code up. Null when somebody got there first. Do it in the same transaction as what it gives. */
export async function spendInvite(kind: InviteGrant["kind"], code: string, now = Date.now()): Promise<InviteCode | null> {
  const [row] = await (await getDb()).update(inviteCodes).set({ usedAt: new Date(now).toISOString() }).where(usable(kind, code, now)).returning();
  return row ? toInvite(row) : null;
}

/** Codes a month past their end are cleared out. */
export async function sweepInvites(now = Date.now()): Promise<void> {
  await (await getDb()).delete(inviteCodes).where(lt(inviteCodes.expiresAt, new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString()));
}

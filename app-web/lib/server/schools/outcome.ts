import { sql } from "drizzle-orm";
import { getDb, inTransaction } from "@/lib/server/db/client";

export type Outcome<T = object> = ({ ok: true } & T) | { ok: false; message: string };

/** Thrown inside `allOrNothing` to undo everything done so far and say why. */
export class Refused extends Error {}

/** One transaction whose refusals come back as words instead of errors. */
export async function allOrNothing<T extends object>(fn: () => Promise<T>): Promise<Outcome<T>> {
  try {
    return { ok: true, ...(await inTransaction(fn)) };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, message: error.message };
    throw error;
  }
}

/**
 * One change at a time to who works at a school and which classes it has: two administrators removing each other at the
 * same moment are taken one after the other. Held until the transaction ends.
 */
export async function lockSchool(schoolId: string): Promise<void> {
  await (await getDb()).execute(sql`select pg_advisory_xact_lock(hashtext(${`school:${schoolId}`}))`);
}

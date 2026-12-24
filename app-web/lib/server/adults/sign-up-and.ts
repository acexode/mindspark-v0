import "server-only";
import type { Adult } from "@/lib/domain/adults/types";
import { signOut } from "@/lib/server/auth";
import { deleteEverything } from "@/lib/server/erasure";
import { signUpAdult, type AdultSignUp } from "./sign-up";

/**
 * Makes an adult's account together with what brought them: a school, a place on a staff list. The account goes through
 * the sign-in library, which can't share a transaction with it, so if the second part fails the account is taken away
 * again and nobody is left with half of either.
 */
export async function signUpAnd<T extends object>(input: AdultSignUp, then: (adult: Adult) => Promise<({ ok: true } & T) | { ok: false; message: string }>): Promise<({ ok: true; adult: Adult } & T) | { ok: false; errors: Record<string, string> }> {
  const made = await signUpAdult(input);
  if (!made.ok) return made;
  const undo = async () => {
    await signOut();
    await deleteEverything(made.adult.id);
  };
  let done: ({ ok: true } & T) | { ok: false; message: string };
  try {
    done = await then(made.adult);
  } catch (error) {
    await undo();
    throw error;
  }
  if (done.ok) return { ...done, adult: made.adult };
  await undo();
  return { ok: false, errors: { form: done.message } };
}

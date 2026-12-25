import "server-only";
import type { MyCard } from "@/lib/domain/school-cards/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { currentProfileId } from "@/lib/server/auth";
import { readProfileById } from "@/lib/server/profile/store";
import { cardsOf } from "./mine";

/** The report cards of whoever is signed in as a student. Null for an adult, or nobody. */
export async function myOwnCards(): Promise<{ profile: StudentProfile; cards: MyCard[] } | null> {
  const id = await currentProfileId();
  const profile = id ? await readProfileById(id) : null;
  return id && profile ? { profile, cards: await cardsOf(id, profile) } : null;
}

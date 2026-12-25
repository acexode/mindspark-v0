import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { isFor } from "@/lib/domain/notices/audience";
import type { NoticeAudience } from "@/lib/domain/notices/types";
import { getDb } from "@/lib/server/db/client";
import { guardians, profiles } from "@/lib/server/db/schema";
import type { SchoolRepo } from "@/lib/server/schools/repo";

/** How many people can open a notice in Mindspark, and who it will miss. Numbers only: the school never sees who opened one. */
export interface Reach {
  students: number;
  parents: number;
  staff: number;
  /** Students it is about with no account, and with no parent linked. The school has to tell these another way. */
  withoutLogIn: number;
  withoutParent: number;
  canOpen: number;
}

/** Reads the lists once, then answers for any audience. */
export async function reachCounter(repo: SchoolRepo): Promise<(audience: NoticeAudience) => Reach> {
  const [students, staff] = await Promise.all([repo.students(), repo.staff()]);
  const ids = students.flatMap((s) => s.profileId ?? []);
  // Secondary only: a university student chooses what a parent sees, and a school's notices are not among the choices (parentSight).
  const links =
    ids.length === 0
      ? []
      : await (await getDb())
          .select({ adultId: guardians.adultId, childId: guardians.childId })
          .from(guardians)
          .innerJoin(profiles, eq(profiles.id, guardians.childId))
          .where(and(inArray(guardians.childId, ids), sql`${profiles.data}->>'educationLevel' = 'secondary'`));
  const parentsOf = new Map<string, string[]>();
  for (const l of links) parentsOf.set(l.childId, [...(parentsOf.get(l.childId) ?? []), l.adultId]);

  return (audience) => {
    const toStudents = students.filter((s) => isFor(audience, { as: "student", classId: s.classId }));
    const toParents = students.filter((s) => isFor(audience, { as: "parent", classIds: [s.classId] }));
    const adults = new Set(toParents.flatMap((s) => (s.profileId ? (parentsOf.get(s.profileId) ?? []) : [])));
    const reach = {
      students: toStudents.filter((s) => s.profileId).length,
      parents: adults.size,
      staff: isFor(audience, { as: "staff" }) ? staff.filter((s) => s.profileId).length : 0,
      withoutLogIn: toStudents.filter((s) => !s.profileId).length,
      withoutParent: toParents.filter((s) => !s.profileId || !parentsOf.has(s.profileId)).length,
    };
    return { ...reach, canOpen: reach.students + reach.parents + reach.staff };
  };
}

import type { AccountSummary } from "@/lib/server/auth/types";
import { classRepo } from "@/lib/server/classes/store";
import { schoolsAvailable, schoolsCanSignUp } from "@/lib/server/schools/available";
import { workplacesOf } from "@/lib/server/schools/repo";
import { childrenOf } from "./guardians";

/** One place an adult can be: a school they run, the classes they teach, their children, or the list of schools for whoever runs Mindspark. */
export interface Area {
  id: string;
  kind: "school" | "teaching" | "family" | "owner";
  href: string;
  label: string;
}

/**
 * Everywhere this adult belongs, in the order they are offered. One person can run a school, teach in another and have a
 * child in a third. Someone with nowhere yet has an empty list and starts at /start.
 */
export async function areasOf(account: Pick<AccountSummary, "profileId" | "role">): Promise<Area[]> {
  const id = account.profileId;
  const rooms = await classRepo().classesOf(id);
  const [places, children] = schoolsAvailable() ? await Promise.all([workplacesOf(id), childrenOf(id)]) : [[], []];
  const working = places.filter(({ school }) => school.status === "waiting" || school.status === "approved");
  const owner = schoolsCanSignUp() && (await classRepo().getTeacher(id))?.owner === true;
  const teaches = account.role === "teacher" || rooms.length > 0 || working.some(({ staff }) => !staff.admin);
  return [
    ...working.filter(({ staff }) => staff.admin).map(({ school }): Area => ({ id: school.id, kind: "school", href: `/school/${school.id}`, label: school.name })),
    ...(teaches ? [{ id: "teaching", kind: "teaching", href: "/teach", label: "My classes" } as const] : []),
    ...(children.length > 0 ? [{ id: "family", kind: "family", href: "/family", label: "My children" } as const] : []),
    ...(owner ? [{ id: "owner", kind: "owner", href: "/owner", label: "All schools" } as const] : []),
  ];
}

/** Where someone goes when they log in. */
export async function landingFor(account: Pick<AccountSummary, "profileId" | "role">): Promise<string> {
  if (account.role === "student") return "/home";
  return (await areasOf(account))[0]?.href ?? "/start";
}

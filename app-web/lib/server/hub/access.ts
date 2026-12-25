import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { School } from "@/lib/domain/schools/types";
import { isAdultRole } from "@/lib/domain/auth/validation";
import { currentAccount } from "@/lib/server/auth";
import { runMode } from "@/lib/server/mode";
import { schoolAccess } from "@/lib/server/schools/access";
import { schoolsByStatus } from "@/lib/server/schools/repo";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { saysFromHere } from "./door";

/** One computer serving one school over its own Wi-Fi (docs/offline-design.md §3). Everywhere else none of this exists. */
export const isSchoolServer = (): boolean => runMode() === "hub" && schoolsAvailable();

/** The school this server is for. Null until it has been set up. */
export async function theSchool(): Promise<School | null> {
  return (await schoolsByStatus("approved"))[0] ?? null;
}

/** Whether the page was opened on the server computer itself. */
export async function onThisComputer(): Promise<boolean> {
  return saysFromHere(await headers());
}

/** A school server with no school yet has nothing to log in to. The set-up page says so, or sets it up. */
export async function needsSettingUp(): Promise<boolean> {
  return isSchoolServer() && (await theSchool()) === null;
}

export type ServerPass =
  | { ok: true; school: School; /** Logged in as the school's administrator: may change things and see folders. */ admin: boolean; here: boolean }
  | { ok: false };

/**
 * The server's own page: for the school's administrators from anywhere in the school, and for whoever is at the computer
 * itself, who sees how it is doing and can make a safety copy but changes nothing. A student is refused even there, and
 * everybody else on the Wi-Fi is told there is no such page.
 */
export async function serverAccess(): Promise<ServerPass> {
  if (!isSchoolServer()) return { ok: false };
  const school = await theSchool();
  if (!school) return { ok: false };
  const admin = (await schoolAccess(school.id, "admin")).ok;
  const here = await onThisComputer();
  if (admin) return { ok: true, school, admin, here };
  const account = await currentAccount();
  return here && (!account || isAdultRole(account.role)) ? { ok: true, school, admin: false, here } : { ok: false };
}

export async function requireServer(): Promise<Extract<ServerPass, { ok: true }>> {
  if (await needsSettingUp()) redirect("/server/set-up");
  const access = await serverAccess();
  return access.ok ? access : notFound();
}

/** For what changes the server or shows its folders. */
export async function serverAdmin(): Promise<Extract<ServerPass, { ok: true }> | null> {
  const access = await serverAccess();
  return access.ok && access.admin ? access : null;
}

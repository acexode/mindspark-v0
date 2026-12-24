import "server-only";
import { headers } from "next/headers";
import type { SlipClass } from "@/features/school-lists/components/slip-run";
import { reachable } from "@/lib/server/invites/address";
import type { ListPass } from "./access";
import { choicesOf, listOf } from "./list";

/** Who can have a slip, class by class, leaving out classes with nothing to print; or one student alone. */
export async function slipClasses(pass: ListPass, only?: string): Promise<SlipClass[]> {
  const students = (await listOf(pass)).filter((s) => !s.leftAt && (!only || s.id === only));
  return choicesOf(pass)
    .map((c) => {
      const here = students.filter((s) => s.classId === c.id);
      return { id: c.id, name: c.name, fresh: here.filter((s) => s.state === "none").map((s) => s.id), waiting: here.filter((s) => s.state === "waiting").map((s) => s.id) };
    })
    .filter((c) => c.fresh.length + c.waiting.length > 0);
}

/** Where a printed slip sends people: this site as others reach it. */
export const siteAddress = async (): Promise<string | null> => reachable(await headers());

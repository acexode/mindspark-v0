"use server";

import { isObservation } from "@/lib/content/lab-schema";
import { getLab } from "@/lib/content/labs";
import { checkNaming, isNamingValue, namingOpen, saltFor, type NamingCheck } from "@/lib/domain/labs/naming";
import { labStateOf, withNaming, withNotebook } from "@/lib/domain/labs/state";
import { NAMING_PARTS, type NamingPart, type ReadingsCheck } from "@/lib/domain/labs/types";
import { checkNotebook, cleanRecords } from "@/lib/domain/simulations/salt-analysis/check";
import { readProfile, updateProfile } from "@/lib/server/profile/store";

type Result<T> = ({ ok: true } & T) | { ok: false; message: string };

const NOT_FOUND = { ok: false as const, message: "That experiment is not available." };

async function openNotebook(labId: string) {
  const lab = getLab(labId);
  if (!lab || !isObservation(lab)) return null;
  const profile = await readProfile();
  const active = profile ? labStateOf(profile).active[labId] : undefined;
  return { lab, active };
}

/** Checks an observation practical's notebook against the salt in this attempt's bottle, and keeps it. */
export async function checkLabNotebook(labId: string, rawRecords: unknown): Promise<Result<{ check: ReadingsCheck }>> {
  const open = await openNotebook(labId);
  if (!open) return NOT_FOUND;
  const { lab, active } = open;
  if (!active?.prediction) return { ok: false, message: "Make your prediction first." };
  const records = cleanRecords(rawRecords).filter((r) => lab.setup.tests.some((t) => r.step.startsWith(`${t}.`)));
  const { missed, ...check } = checkNotebook(saltFor(lab.setup, active.seed), records, active.missed);
  await updateProfile((p) => ({ ...p, labs: withNotebook(labStateOf(p), labId, records, { ...check, missed }) }));
  return { ok: true, check };
}

/** One part of the salt's name (positive ion, negative ion, formula), checked against the bottle: two tries. */
export async function nameSalt(labId: string, part: NamingPart, value: string): Promise<Result<{ result: NamingCheck }>> {
  const open = await openNotebook(labId);
  if (!open) return NOT_FOUND;
  const { lab, active } = open;
  if (!NAMING_PARTS.includes(part) || typeof value !== "string" || !isNamingValue(part, value)) return { ok: false, message: "Choose one of the answers." };
  if (!active?.readings?.complete) return { ok: false, message: "Finish your notebook first." };
  if (!namingOpen(active.naming, part)) return { ok: false, message: part === "formula" ? "Name both ions first." : "You have already settled this." };
  const result = checkNaming(saltFor(lab.setup, active.seed), part, value, active.naming?.[part]?.tries ?? 0);
  await updateProfile((p) => ({ ...p, labs: withNaming(labStateOf(p), labId, part, { value, ok: result.ok, tries: result.tries }) }));
  return { ok: true, result };
}

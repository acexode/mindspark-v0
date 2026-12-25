"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import path from "node:path";
import { copyDue } from "@/lib/domain/school-server/copies";
import { passwordError, validateTeacherSignUp } from "@/lib/domain/auth/validation";
import { signUpAnd } from "@/lib/server/adults/sign-up-and";
import { currentAccount } from "@/lib/server/auth";
import { needsSettingUp, onThisComputer, serverAccess, serverAdmin } from "@/lib/server/hub/access";
import { copiesDir, putOnDrive } from "@/lib/server/hub/copies/files";
import { lockFrom } from "@/lib/server/hub/copies/lock";
import { lastCopy, makeCopy } from "@/lib/server/hub/copies/make";
import { otherDrives } from "@/lib/server/hub/facts";
import { foundHere } from "@/lib/server/hub/found";
import { thisComputer } from "@/lib/server/hub/network";
import { changeServerSettings } from "@/lib/server/hub/settings";
import { readAdult, readSchool, str, typed } from "@/features/schools/server/read-school";
import type { SchoolFormState } from "@/features/schools/server/school-actions";

export type Said = { ok: boolean; message: string };

const REFUSED: Said = { ok: false, message: "Log in as the school's administrator to do that." };

/** The school and its first administrator. Only on the computer itself, and only once. */
export async function setUpServer(_previous: SchoolFormState, form: FormData): Promise<SchoolFormState> {
  const values = typed(form);
  if (!(await needsSettingUp())) return { errors: { form: "This server has its school already. Log in instead." }, values };
  if (!(await onThisComputer())) return { errors: { form: "Do this on the server computer itself." }, values };
  if (await currentAccount()) return { errors: { form: "Log out first, then set the school up." }, values };
  const { country, details, role, errors } = readSchool(form);
  const adult = { ...readAdult(form), country };
  Object.assign(errors, validateTeacherSignUp({ ...adult, school: "" }));
  if (Object.keys(errors).length > 0) return { errors, values };
  const made = await signUpAnd(adult, (who) => foundHere(who, details, country, role));
  if (!made.ok) return { errors: made.errors, values };
  redirect("/server?new=1");
}

/** Anybody who may see the server page may make a copy: it can only help. */
export async function copyNow(): Promise<Said> {
  const access = await serverAccess();
  if (!access.ok) return REFUSED;
  const made = await makeCopy("asked");
  revalidatePath("/server");
  if (!made.ok) return { ok: false, message: made.message };
  if (made.drive && !made.drive.ok) return { ok: false, message: `The copy is on this computer, but not on the other drive. ${made.drive.message}` };
  return { ok: true, message: made.drive ? "Done. The copy is on this computer and on the other drive." : "Done. The copy is on this computer." };
}

export async function chooseAddress(address: string): Promise<Said> {
  if (!(await serverAdmin())) return REFUSED;
  if (!thisComputer().addresses.some((a) => a.address === address)) return { ok: false, message: "This computer no longer has that address." };
  changeServerSettings({ address });
  revalidatePath("/server", "layout");
  return { ok: true, message: "Changed. New QR codes and sheets use this address." };
}

/** Where each copy goes as well. Only a drive that is plugged in now can be chosen; it starts with the newest copy. */
export async function chooseDrive(drive: string): Promise<Said> {
  if (!(await serverAdmin())) return REFUSED;
  if (drive === "") {
    changeServerSettings({ drive: null, driveAt: null });
    revalidatePath("/server");
    return { ok: true, message: "Copies are kept on this computer only." };
  }
  const found = (await otherDrives()).find((d) => d.path === drive);
  if (!found) return { ok: false, message: "That drive isn't plugged in any more." };
  let last = await lastCopy();
  const now = Date.now();
  if (!last || copyDue(last.at, now)) {
    const made = await makeCopy("asked");
    if (!made.ok) return { ok: false, message: made.message };
    last = await lastCopy();
  }
  const put = await putOnDrive(path.join(copiesDir(), last!.name), found.path, now);
  if (put.ok) changeServerSettings({ drive: found.path, driveAt: now });
  revalidatePath("/server");
  return put.ok ? { ok: true, message: `Done. Every copy goes on drive ${found.path.slice(0, 2)} too, whenever it is plugged in.` } : { ok: false, message: put.message };
}

/** An empty password takes the lock off. Either way it is for copies made from now on. */
export async function setCopyPassword(form: FormData): Promise<Said> {
  if (!(await serverAdmin())) return REFUSED;
  const password = str(form.get("password"));
  if (form.get("remove") === "1") {
    changeServerSettings({ lock: null });
    revalidatePath("/server");
    return { ok: true, message: "New copies have no password." };
  }
  const problem = passwordError(password, "");
  if (problem) return { ok: false, message: problem };
  if (password !== str(form.get("again"))) return { ok: false, message: "The two passwords are not the same." };
  changeServerSettings({ lock: await lockFrom(password) });
  revalidatePath("/server");
  return { ok: true, message: "Saved. Copies made from now on need this password." };
}

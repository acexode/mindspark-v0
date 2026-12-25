"use server";

import { redirect } from "next/navigation";
import { isAdultRole, passwordError } from "@/lib/domain/auth/validation";
import { getPrivacyNotice } from "@/lib/content/legal";
import { adultRecord } from "@/lib/server/adults/access";
import { landingFor } from "@/lib/server/adults/landing";
import { chooseOwnPassword, currentAccount, isPresentPassword } from "@/lib/server/auth";

export interface NewPasswordState {
  error?: string;
}

/** Someone who logged in with a password another person chose (a school's slip, a reset) picks their own. */
export async function chooseNewPassword(_previous: NewPasswordState, formData: FormData): Promise<NewPasswordState> {
  const account = await currentAccount();
  if (!account) redirect("/login");
  if (!account.temporaryPassword) redirect("/");
  const password = String(formData.get("password") ?? "");
  const problem = passwordError(password, account.signInName);
  if (problem) return { error: problem };
  // The slip may have been read by others: the point of this page is that nobody else knows the new one.
  const same = await isPresentPassword(password);
  if (same === true) return { error: "That's the password you were given. Choose one only you know." };
  if (same === "rate-limited") return { error: "That's a lot of tries. Wait a minute, then try again." };
  if (!(await chooseOwnPassword(password))) return { error: "Something went wrong on our side. Please try again." };
  if (!isAdultRole(account.role)) redirect("/");
  // Straight to the right page: a page that only sends people on shows nothing while the next one loads.
  const agreed = (await adultRecord(account)).consent.noticeVersion >= getPrivacyNotice().version;
  redirect(agreed ? await landingFor(account) : "/privacy/agree?next=/start");
}

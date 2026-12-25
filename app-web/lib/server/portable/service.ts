import { isAdultRole } from "@/lib/domain/auth/validation";
import packageJson from "@/package.json";
import { CURRENT_EXPORT_VERSION, fileNameFor, IMPORT_PROBLEM_MESSAGES, MAX_PASSWORD, MIN_PASSWORD, type ImportProblem } from "@/lib/domain/portable/format";
import { migratePayload } from "@/lib/domain/portable/migrate";
import { hasProgress, planRestore, previewOf, type PreviewView } from "@/lib/domain/portable/restore-plan";
import { getSubject } from "@/lib/content/loader";
import { currentAccount, currentProfileId } from "@/lib/server/auth";
import { decodeExport, encodeExport } from "./codec";
import { AccountNotEmptyError, applyRestore, collectExport, holdingsOf } from "./transfer";

/**
 * Download my progress, and bring progress from another device. The routes call only these. Who the student is
 * always comes from lib/server/auth; the file never decides which profile it is written to.
 *
 * Import policy: only into a signed-in account with no learning progress yet (a new hosted account, or a fresh
 * laptop). Merging two histories properly needs device ids and recomputed mastery, which is the sync work (plan
 * §6.1 C); until then an account that has progress refuses an import rather than mixing two students' records.
 *
 * Forged files. A file is not signed (a laptop could not keep a signing key from its own user), so a student can edit
 * theirs before importing it. What that can do: set their own mastery, XP, streak and history to anything within the
 * schema's limits, in their own fresh account only. What it cannot do: reach any other profile (the target is always
 * the signed-in account), add or change a password, session, sign-in name or tutor key (none are read from the file),
 * import twice or over real progress (refused), skip the checks (size, gzip bomb, checksum, zod schema, image-only
 * school logo, no unknown fields), or hide that it happened (the profile, the report and the evidence log record each
 * import). Teachers should read imported progress as self-reported until it is confirmed by work done here.
 */
export const APP_VERSION: string = packageJson.version;

export type ExportOutcome = { ok: true; bytes: Buffer; fileName: string } | { ok: false; status: number; message: string };

export function passwordProblem(password: string | undefined): string | null {
  if (password === undefined || password === "") return null;
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters for the password, or leave it empty.`;
  if (password.length > MAX_PASSWORD) return "That password is too long.";
  return null;
}

export async function exportCurrentProfile(password?: string, now = new Date()): Promise<ExportOutcome> {
  const profileId = await currentProfileId();
  if (!profileId) return { ok: false, status: 404, message: "There's no progress on this device yet." };
  const problem = passwordProblem(password);
  if (problem) return { ok: false, status: 400, message: problem };

  const collected = await collectExport(profileId);
  if (!collected.profile) return { ok: false, status: 404, message: "There's no progress on this device yet." };
  // Checked on the way out as well as in: a file that this app writes must always be one it can read back.
  const checked = migratePayload(CURRENT_EXPORT_VERSION, collected);
  if (!checked.ok) {
    console.error("[portable] an export did not pass its own schema; nothing was downloaded");
    return { ok: false, status: 500, message: "Something in your progress couldn't be packed. Nothing was downloaded; please tell your teacher." };
  }
  const bytes = await encodeExport(checked.payload, { appVersion: APP_VERSION, now, password: password || undefined });
  return { ok: true, bytes, fileName: fileNameFor(checked.payload.profile.preferredName, now.toISOString()) };
}

export type ImportOutcome<T> =
  | ({ ok: true } & T)
  | { ok: false; status: number; problem: ImportProblem | "guest" | "has-progress"; message: string };

const GUEST_MESSAGE = "Create an account or log in first, then bring your progress into it. That way it is kept safe under your name.";
const HAS_PROGRESS_MESSAGE =
  "This account already has progress, so a file can't be added to it without mixing two records. Bring it into a new account instead.";

async function decodeFor(bytes: Uint8Array, password: string | undefined) {
  const account = await currentAccount();
  // An adult has no student progress to bring in or to hold.
  if (!account || isAdultRole(account.role)) return { ok: false as const, status: 403, problem: "guest" as const, message: GUEST_MESSAGE };
  const decoded = await decodeExport(bytes, password || undefined);
  if (!decoded.ok) {
    const status = decoded.problem === "too-big" ? 413 : decoded.problem === "password-needed" || decoded.problem === "wrong-password" ? 401 : 422;
    return { ok: false as const, status, problem: decoded.problem, message: IMPORT_PROBLEM_MESSAGES[decoded.problem] };
  }
  return { ...decoded, profileId: account.profileId };
}

export async function previewImport(bytes: Uint8Array, password?: string): Promise<ImportOutcome<{ preview: PreviewView }>> {
  const decoded = await decodeFor(bytes, password);
  if (!decoded.ok) return decoded;
  const preview = previewOf(decoded.payload, decoded.manifest);
  const subjects = preview.subjectIds.map((id) => getSubject(id)?.name).filter((name): name is string => Boolean(name));
  const blocked = hasProgress(await holdingsOf(decoded.profileId));
  return { ok: true, preview: { ...preview, subjects, encrypted: decoded.manifest.encrypted, blocked } };
}

export async function confirmImport(bytes: Uint8Array, password?: string, now = new Date()): Promise<ImportOutcome<{ answers: number }>> {
  const decoded = await decodeFor(bytes, password);
  if (!decoded.ok) return decoded;
  if (hasProgress(await holdingsOf(decoded.profileId))) return { ok: false, status: 409, problem: "has-progress", message: HAS_PROGRESS_MESSAGE };
  const plan = planRestore(decoded.payload, decoded.manifest, now);
  try {
    await applyRestore(decoded.profileId, plan);
  } catch (error) {
    if (error instanceof AccountNotEmptyError) return { ok: false, status: 409, problem: "has-progress", message: HAS_PROGRESS_MESSAGE };
    throw error;
  }
  return { ok: true, answers: plan.profile.imports?.at(-1)?.answers ?? 0 };
}

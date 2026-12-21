import "server-only";
import { calibration, type Calibration } from "@/lib/domain/confidence/calibration";
import { readEvidence } from "@/lib/server/evidence/store";
import { currentSessionId } from "@/lib/server/profile/store";

/**
 * The signed-in student's confidence calibration, computed on read from their evidence log. Null below 30 rated
 * answers, with no profile, or if the log cannot be read: the line is a nice-to-have and never breaks a page.
 */
export async function readCalibration(profileId?: string | null): Promise<Calibration | null> {
  const id = profileId ?? (await currentSessionId());
  if (!id) return null;
  try {
    return calibration(await readEvidence(id, { kinds: ["answer"] }));
  } catch (error) {
    console.warn(`[confidence] could not read the evidence log: ${(error as Error)?.name ?? "error"}`);
    return null;
  }
}

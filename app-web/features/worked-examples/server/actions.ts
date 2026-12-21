"use server";

import { logEvidence } from "@/lib/server/evidence/store";
import { currentSessionId } from "@/lib/server/profile/store";
import {
  checkExamplePrediction,
  finishExampleWalk,
  type EvidenceSink,
  type FinishResult,
  type PredictResult,
} from "@/lib/server/worked-examples/walk";

async function evidenceSink(): Promise<EvidenceSink> {
  const profileId = await currentSessionId();
  return (events) => logEvidence(profileId, events);
}

/** The student's pick at a predict step, checked on the server. The step is revealed with the verdict. */
export async function checkPredict(exampleId: string, step: number, optionId: string): Promise<PredictResult> {
  return checkExamplePrediction({ exampleId, step, optionId }, await evidenceSink());
}

/** Every step has been shown: record the walkthrough as finished and fetch its closing check. */
export async function finishExample(exampleId: string): Promise<FinishResult> {
  return finishExampleWalk(exampleId, await evidenceSink());
}

/** Small, explainable goals derived from what a student has already done. Nothing here is stored: it is recomputed on read. */
export interface MilestoneInput {
  answered: number;
  /** Days in a row, now. */
  streak: number;
  /** The longest run so far, so a goal once reached stays reached. */
  bestStreak?: number;
  /** Subtopics whose mastery state is "mastered". */
  masteredUnits: number;
}

export interface Milestone {
  id: string;
  label: string;
  earned: boolean;
  /** "7 / 10" while in progress, "Done" when earned. */
  progress: string;
}

function counted(id: string, label: string, have: number, need: number, best = have): Milestone {
  const earned = Math.max(have, best) >= need;
  return { id, label, earned, progress: earned ? "Done" : `${have} / ${need}` };
}

export function milestones({ answered, streak, bestStreak, masteredUnits }: MilestoneInput): Milestone[] {
  return [
    counted("answers-10", "10 questions answered", answered, 10),
    counted("answers-50", "50 questions answered", answered, 50),
    counted("answers-100", "100 questions answered", answered, 100),
    counted("streak-3", "3-day streak", streak, 3, bestStreak),
    counted("streak-7", "7-day streak", streak, 7, bestStreak),
    counted("mastered-1", "First unit mastered", masteredUnits, 1),
  ];
}

/** The nearest goal still to earn, as a sentence for the banner under the medals. Null when everything is earned. */
export function nextMilestoneHint(list: Milestone[], input: MilestoneInput): string | null {
  const next = list.find((m) => !m.earned);
  if (!next) return null;
  if (next.id.startsWith("answers-")) {
    const need = Number(next.id.slice(8));
    const left = need - input.answered;
    return `${left} more question${left === 1 ? "" : "s"} to answer to reach ${need}.`;
  }
  if (next.id.startsWith("streak-")) {
    const need = Number(next.id.slice(7));
    const left = need - input.streak;
    return `${left} more day${left === 1 ? "" : "s"} in a row to reach a ${need}-day streak.`;
  }
  return "Score well on every question in one unit to master it.";
}

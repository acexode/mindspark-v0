/**
 * The plain-words reason for every status change, built by code (never by a model). Written to the student, in the
 * second person, without blame: a pattern is a habit to unlearn, not a verdict on the student.
 */

/** "Friday 25 December": the day is a yyyy-mm-dd string, so it is formatted in UTC. */
export function dayLabel(day: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

const words = ["no", "one", "two", "three", "four", "five", "six"];
const count = (n: number, noun: string) => `${words[n] ?? n} ${noun}${n === 1 ? "" : "s"}`;

export const reasons = {
  noticed: () => "You chose an answer that comes from this mistake once. One slip is not a pattern, so nothing changes yet.",
  suspectedByQuestions: (questions: number, days: number) =>
    `You chose an answer that comes from this mistake on ${count(questions, "different question")} in the last ${days} days.`,
  suspectedWithPrediction: (days: number) =>
    `You chose an answer that comes from this mistake on a question, and predicted the same step in a worked example, in the last ${days} days.`,
  suspectedVerySure: () => "You said you were very sure of an answer that comes from this mistake.",
  suspectedAgainAfterDismissed: (hits: number) =>
    `It came up again on ${count(hits, "new question")} after the last check said it was a false alarm.`,
  suspectedAgainAfterResolved: () => "It has come back since you put it right, so it is worth a quick look again.",
  checking: (questions: number) => `You started a ${count(questions, "question")} check.`,
  confirmed: (pattern: number, total: number) => `${pattern} of the ${total} check questions went wrong in exactly this way.`,
  dismissed: (pattern: number, total: number) =>
    pattern === 0
      ? `None of the ${total} check questions went wrong this way.`
      : `Only ${pattern} of the ${total} check questions went wrong this way, which is not enough to call it a pattern.`,
  followUpRight: (nextOn: string) => `You got the first follow-up right. One more on ${dayLabel(nextOn)} and this is put right.`,
  followUpWrong: () => "The follow-up question went wrong, so we will keep working on this one and check again in a few days.",
  hitWhileConfirmed: () => "It came up again in your practice, so the next follow-up starts the count again.",
  resolved: () => "You got the follow-up questions right on two different days, well after the check.",
  guided: (nextOn: string) => `You worked through the fix. A one-question follow-up is due on ${dayLabel(nextOn)}.`,
};

import { dayWords, daysFrom, nameSome, plural } from "./words";

/**
 * A child's last seven days in one or two sentences, and one thing a parent can do about it. Rules, not a model, so each
 * sentence can be checked against the facts. Three promises: it says only what is true; a quiet week is a quiet week and
 * never a failure; it never compares the child with anyone.
 */
export interface WeekFacts {
  /** First name. */
  name: string;
  today: string;
  /** Null when the student doesn't share it: then nothing here may hint at when they studied. */
  days: { studied: number; answered: number; last: string | null } | null;
  /** Null when the student doesn't share their report. */
  topics: {
    /** Learnt from the start to a good standard in the last seven days. */
    finished: string[];
    /** Known before, and practised well in the last seven days. */
    wentWell: string[];
    /** The lesson that most needs practice now, practised at least a few times. */
    needsWork: string | null;
  } | null;
  /** The account is less than a week old. */
  isNew: boolean;
  /** Has a password someone else made and hasn't logged in with it yet. */
  waitingToLogIn: boolean;
  /** Their school's calendar says it is on holiday. False when we don't know. */
  onHoliday: boolean;
  exam: { name: string; date: string } | null;
}

export type WeekKind = "not-started" | "first-week" | "studied" | "ahead" | "quiet" | "resting" | "partial";
export interface WeekWords {
  kind: WeekKind;
  sentences: string[];
  /** One thing to do, or null when there is nothing honest to suggest. */
  help: string | null;
}

/** How near an exam has to be before it leads. */
export const EXAM_SEASON_DAYS = 45;
/** Quiet for longer than this reads better as a date than as "a quiet week". */
const LONG_QUIET_DAYS = 14;
/** This many days of study, something finished and nothing weak: well ahead. */
const AHEAD_DAYS = 3;

/** "The UTME is in 23 days." Null when it is past, or too far off to mention. */
function examNear(exam: WeekFacts["exam"], today: string): { days: number; words: string } | null {
  if (!exam) return null;
  const days = daysFrom(today, exam.date);
  if (days < 0 || days > EXAM_SEASON_DAYS) return null;
  return { days, words: days === 0 ? `The ${exam.name} is today.` : days === 1 ? `The ${exam.name} is tomorrow.` : `The ${exam.name} is in ${days} days.` };
}

/** "studied on 4 days and finished Quadratic Equations". */
function did(facts: WeekFacts, days: NonNullable<WeekFacts["days"]>): string {
  const studied = `studied on ${plural(days.studied, "day")}`;
  const { finished = [], wentWell = [] } = facts.topics ?? {};
  if (finished.length > 0) return `${studied} and finished ${nameSome(finished)}`;
  if (wentWell.length > 0) return `${studied} and did well in ${nameSome(wentWell)}`;
  return days.answered > 0 ? `${studied} and answered ${plural(days.answered, "question")}` : studied;
}

export function weekWords(facts: WeekFacts): WeekWords | null {
  const { name, today, days, topics } = facts;
  if (!days) return topics ? partial(facts) : null;
  const exam = examNear(facts.exam, today);

  if (days.last === null) {
    return {
      kind: "not-started",
      sentences: [facts.waitingToLogIn ? `${name} hasn't logged in yet.` : `${name} hasn't started studying here yet.`],
      help: `Sit with ${name} for ten minutes and open the first lesson together.`,
    };
  }
  if (days.studied === 0) return quiet(facts, days.last, exam);

  const weak = topics?.needsWork ?? null;
  const holiday = facts.onHoliday ? ", even with school on holiday" : "";
  const first = `${facts.isNew ? "In the first week, " : ""}${name} ${did(facts, days)}${holiday}.`;
  const ahead = topics !== null && !weak && topics.finished.length > 0 && days.studied >= AHEAD_DAYS;
  const sentences = [first];
  if (weak) sentences.push(`${weak} still needs work.`);
  else if (exam) sentences.push(exam.words);
  else if (ahead) sentences.push("Nothing needs extra work right now.");
  return { kind: facts.isNew ? "first-week" : ahead ? "ahead" : "studied", sentences, help: helpFor(facts, exam, weak) };
}

function helpFor({ name, topics }: WeekFacts, exam: ReturnType<typeof examNear>, weak: string | null): string | null {
  if (exam && exam.days <= 1) return "A good meal, an early night and leaving home in good time will help more than late studying.";
  if (exam) return `${weak ? `${exam.words} ` : ""}Ask ${name} to sit one practice paper this weekend, and keep the time for them.`;
  if (weak) return `Ask ${name} to explain ${weak} to you: that is the best practice there is.`;
  const good = topics?.finished[0] ?? topics?.wentWell[0];
  if (good) return `Ask ${name} to teach you something from ${good}. Explaining it makes it stick.`;
  return topics ? `Ask ${name} to show you one question they answered, and how they worked it out.` : null;
}

function quiet(facts: WeekFacts, last: string, exam: ReturnType<typeof examNear>): WeekWords {
  const { name, today, topics } = facts;
  if (exam) {
    return {
      kind: "quiet",
      sentences: [`${name} last studied here on ${dayWords(last)}.`, exam.words],
      help: exam.days <= 1 ? helpFor(facts, exam, null) : topics && `Offer to sit nearby while ${name} does ten questions. Ten is enough to start again.`,
    };
  }
  if (facts.onHoliday) {
    return {
      kind: "resting",
      sentences: [`School is on holiday, and ${name} has had a rest from Mindspark this week.`],
      help: `Rest is good. If ${name} would like to keep things fresh, ten minutes twice a week is plenty.`,
    };
  }
  const since = daysFrom(last, today) > LONG_QUIET_DAYS;
  return {
    kind: "quiet",
    sentences: since
      ? [`It has been quiet here. ${name} last studied on ${dayWords(last)}.`]
      : [`A quiet week: ${name} hasn't studied here in the last 7 days.`, "Some weeks are like that."],
    // A university student who shares only their study days hasn't asked for company.
    help: topics && `Ask what ${name} is learning at school this week. If one thing feels hard, open that lesson together.`,
  };
}

/** A university student who shares the report but not their study days: how things stand, with nothing about when. */
function partial({ name, topics }: WeekFacts): WeekWords {
  const weak = topics?.needsWork ?? null;
  return {
    kind: "partial",
    sentences: [`${name} shares their progress report with you.`, ...(weak ? [`${weak} still needs work.`] : [])],
    help: weak && `Ask ${name} to explain ${weak} to you: that is the best practice there is.`,
  };
}

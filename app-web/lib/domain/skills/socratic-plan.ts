/**
 * Socrates without a model (plan §5.5): a short plan of guiding questions built
 * from the unit's objectives, so a student with no tutor model still gets a
 * sequence of questions. Deterministic and honest: offline, the tutor cannot
 * judge a reply, so it says so and asks the student to check against the lesson.
 */

const MAX_QUESTIONS = 6;
const MAX_OBJECTIVE_QUESTIONS = 4;

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function trimEnd(text: string): string {
  return text.trim().replace(/[.;:!?]+$/, "");
}

/** One guiding question for a learning objective, shaped by its verb. */
export function questionForObjective(objective: string): string {
  const text = trimEnd(objective);
  const [verb = "", ...rest] = text.split(/\s+/);
  const object = rest.join(" ");
  const v = verb.toLowerCase();
  if (!object) return `What would it take to ${lowerFirst(text)}? What do you need to know first?`;
  if (["explain", "describe", "state", "define", "outline", "discuss", "interpret"].includes(v)) {
    return `How would you ${v} ${object} to a classmate, in your own words?`;
  }
  if (["solve", "calculate", "find", "use", "apply", "evaluate", "simplify", "factorise", "factorize", "construct", "draw", "plot", "convert", "determine", "derive"].includes(v)) {
    return `Suppose you had to ${lowerFirst(text)}. What would your very first step be, and why that one?`;
  }
  if (["identify", "distinguish", "compare", "classify", "differentiate", "recognise", "recognize", "list", "name"].includes(v)) {
    return `If you had to ${lowerFirst(text)}, what would you look for first?`;
  }
  return `What would it take to ${lowerFirst(text)}? What do you need to know first?`;
}

export interface SocraticPlanInput {
  focus: string;
  objectives: readonly string[];
  /** True when the student started from a passage they highlighted. */
  fromSelection?: boolean;
}

export function socraticPlan({ focus, objectives, fromSelection }: SocraticPlanInput): string[] {
  const opening = fromSelection
    ? "Read the part you highlighted once more. In your own words, what is it saying?"
    : `Before we start, in a sentence or two and even if you are unsure: what do you already know about ${focus}?`;
  const middle = objectives.slice(0, MAX_OBJECTIVE_QUESTIONS).map(questionForObjective);
  const closing = `Now put it together: in one sentence, what is the main idea of ${focus}?`;
  return [opening, ...middle, closing].slice(0, MAX_QUESTIONS);
}

const CHECK_NOTE = "I can't judge that in detail while I'm offline, so hold your answer up against the lesson before you move on.";
const DONE =
  "That was my last question. Read the lesson once more and check each of your answers against it. When the tutor is back online, I can go through your answers with you.";

/** The offline reply for a turn: the next question in the plan, after a note that the reply was not checked. */
export function socraticFallbackTurn(plan: readonly string[], tutorTurnsSoFar: number): string {
  if (tutorTurnsSoFar >= plan.length) return DONE;
  const question = plan[tutorTurnsSoFar];
  return tutorTurnsSoFar === 0 ? question : `${CHECK_NOTE}\n\n${question}`;
}

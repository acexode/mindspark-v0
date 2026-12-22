import "server-only";
import type { Question } from "@/lib/content/schema";
import { allSubtopicIds, subtopicIdsForTopic } from "@/lib/content/navigation";
import { planBot } from "@/lib/domain/arena/bot";
import { worthOf } from "@/lib/domain/arena/light";
import { BEST_SIZE, buildTurns, DUEL_SIZE, type TurnSource } from "@/lib/domain/arena/match";
import { initialRating, opponentRating, practisedMastery, topicRating } from "@/lib/domain/arena/rating";
import { matchDurationMs } from "@/lib/domain/arena/timing";
import { readArena, type ArenaMatch, type ArenaMode, type StartRequest } from "@/lib/domain/arena/types";
import { lagosWeek, setCode, weeklySeed, weeklySet } from "@/lib/domain/arena/week";
import type { StudentProfile } from "@/lib/domain/student/types";
import { seededRng } from "@/lib/domain/utme/random";
import { arenaSubjectById, hasWeeklySet, topicIdOf } from "./bank";
import { finishArena } from "./play";
import { activeMatch, saveMatch } from "./store";

export type { StartRequest };
export type StartResult = { ok: true; id: string } | { ok: false; message: string };

function source(q: Question): TurnSource {
  const chars = q.stem.length + (q.options ?? []).reduce((n, o) => n + o.text.length, 0);
  return { id: q.id, difficulty: q.difficulty, chars, optionIds: (q.options ?? []).map((o) => o.id) };
}

/** A topic's questions for one match: unseen ones first, mixed in difficulty, at most two from one subtopic while others are left. */
function pickForTopic(pool: Question[], answered: Set<string>, size: number, seed: string): Question[] {
  const fresh = pool.filter((q) => !answered.has(q.id));
  const from = fresh.length >= size ? fresh : pool;
  const ids = weeklySet(
    from.map((q) => ({ id: q.id, topicId: q.subtopicId, difficulty: q.difficulty })),
    seed,
    size,
  );
  const byId = new Map(from.map((q) => [q.id, q]));
  return ids.map((id) => byId.get(id)!);
}

function sameScope(m: ArenaMatch, req: StartRequest): boolean {
  return m.mode === req.mode && m.subjectId === req.subjectId && (req.mode === "weekly" || m.topicId === req.topicId);
}

/**
 * Makes a match. A match already running on the same thing is resumed (a double tap cannot start two); one running
 * on something else is left first, under the usual rule (it stands if half was answered).
 */
export async function startMatch(profileId: string, profile: StudentProfile, req: StartRequest, now = Date.now()): Promise<StartResult> {
  const running = await activeMatch(profileId, now);
  if (running && sameScope(running, req) && !(running.mode === "weekly" && running.week !== lagosWeek(new Date(now)).id)) return { ok: true, id: running.id };
  if (running) await finishArena(profileId, running.id, true);

  const subject = arenaSubjectById(req.subjectId, profile.classLevel);
  if (!subject || subject.subject.level !== profile.educationLevel) return { ok: false, message: "That subject is not available in the Arena." };

  const id = crypto.randomUUID();
  const base = { id, mode: req.mode as ArenaMode, subjectId: subject.subject.id, classLevel: profile.classLevel, startedAt: new Date(now).toISOString() };
  let match: Omit<ArenaMatch, "deadline">;

  if (req.mode === "weekly") {
    if (!hasWeeklySet(subject)) return { ok: false, message: "There are not enough questions for a weekly set in this subject yet." };
    const week = lagosWeek(new Date(now));
    const seed = weeklySeed(week.id, subject.subject.id, profile.classLevel);
    const ids = weeklySet(subject.weeklyPool.map((q) => ({ id: q.id, topicId: topicIdOf(q), difficulty: q.difficulty })), seed);
    const byId = new Map(subject.weeklyPool.map((q) => [q.id, q]));
    // Option order comes from the week's seed too, so the set looks the same on every laptop.
    const turns = buildTurns(ids.map((qid) => source(byId.get(qid)!)), seededRng(`${seed}:options`));
    match = { ...base, week: week.id, setCode: setCode(ids), turns };
  } else {
    const entry = subject.topics.find((t) => t.topic.id === req.topicId);
    if (!entry) return { ok: false, message: "That topic does not have enough questions for the Arena yet." };
    const answered = new Set(Object.values(profile.answeredQuestionIds).flat());
    const size = req.mode === "best" ? BEST_SIZE : DUEL_SIZE;
    // Two players see the answers without either being marked, so that game draws from the whole topic, not the unseen questions first.
    const questions = pickForTopic(entry.questions, req.mode === "versus" ? new Set() : answered, Math.min(size, entry.questions.length), `${id}:pick`);
    const rng = seededRng(id);
    const turns = buildTurns(questions.map(source), rng).map((t, i) => (req.mode === "best" ? t : { ...t, worth: worthOf(i) }));
    match = { ...base, topicId: entry.topic.id, turns };

    if (req.mode === "duel") {
      const subjectMastery = practisedMastery(profile.mastery, allSubtopicIds(subject.subject));
      const start = initialRating(subjectMastery);
      const subjectRating = readArena(profile.arena).ratings[subject.subject.id]?.rating ?? start;
      const pitched = topicRating(subjectRating, practisedMastery(profile.mastery, subtopicIdsForTopic(entry.topic)), subjectMastery);
      const botRating = opponentRating(pitched, rng());
      const plan = planBot(botRating, questions.map((q, i) => ({ difficulty: q.difficulty, limitMs: turns[i]!.limitMs })), rng);
      match = { ...match, playerRating: pitched, subjectStart: start, bot: { rating: botRating, turns: plan } };
    }
  }

  const full: ArenaMatch = { ...match, deadline: new Date(now + matchDurationMs(match.turns)).toISOString() };
  await saveMatch(profileId, full);
  return { ok: true, id };
}

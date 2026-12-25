import { checkpointScore } from "@/lib/domain/offline/checkpoint";
import { gradePackQuestion } from "@/lib/domain/offline/grade";
import { subtopicOf, topicOf } from "@/lib/domain/offline/ids";
import type { OfflineEvent, OfflinePack } from "@/lib/domain/offline/types";
import { isFull, transact } from "./db";
import { sendSoon } from "./send";
import { session, type Session } from "./session";
import { setState } from "./state";
import { announce } from "./tabs";
import type { NewOfflineEvent } from "./types";

/** The last topic read: answers are marked from it one after another, and it can be megabytes. */
let lastRead: { owner: string; pack: OfflinePack } | null = null;

async function packOf(who: Session, topicId: string): Promise<OfflinePack | null> {
  const [row, stored] = await transact(["topics", "packs"], "readonly", async ({ topics, packs }) => {
    const listed = await topics.get([who.owner, topicId]);
    const same = lastRead?.owner === who.owner && lastRead.pack.id === topicId && lastRead.pack.version === listed?.version;
    return [listed, listed && !same ? await packs.get([who.owner, topicId]) : undefined] as const;
  });
  if (!row) return null;
  if (stored) lastRead = { owner: who.owner, pack: stored.pack };
  return lastRead?.pack ?? null;
}

export async function readTopic(topicId: string): Promise<OfflinePack | null> {
  const who = await session();
  return who ? packOf(who, topicId) : null;
}

export async function findTopic(subjectSlug: string, topicSlug: string): Promise<OfflinePack | null> {
  const who = await session();
  if (!who) return null;
  const rows = await transact(["topics"], "readonly", ({ topics }) => topics.all([who.owner]));
  const row = rows.find((entry) => entry.subject.slug === subjectSlug && entry.topic.slug === topicSlug);
  return row ? packOf(who, row.id) : null;
}

export async function isOpen(pack: OfflinePack): Promise<boolean> {
  const { lockedBy } = pack;
  if (!lockedBy) return true;
  const who = await session();
  return who ? transact(["passes"], "readonly", async ({ passes }) => Boolean(await passes.get([who.owner, lockedBy.topicId]))) : false;
}

export async function practised(topicId: string): Promise<string[]> {
  const who = await session();
  return who ? (await transact(["done"], "readonly", ({ done }) => done.all([who.owner, topicId]))).map((row) => row.q) : [];
}

/** The server passes over an event it cannot read, so what a screen measured is put in the shape it accepts. */
function tidy(event: NewOfflineEvent): NewOfflineEvent {
  if (event.k !== "answer") return event;
  const ms = event.ms !== undefined && Number.isFinite(event.ms) ? Math.max(0, Math.round(event.ms)) : undefined;
  return { ...event, ms, value: event.value?.slice(0, 200) };
}

/**
 * Keeps one thing the student did, before anything is sent. Its number is taken in the same step that stores it, so two
 * tabs can never use one number twice.
 */
export async function record(event: NewOfflineEvent): Promise<void> {
  const at = new Date().toISOString();
  const who = await session();
  if (!who) return;
  const topicId = event.k === "answer" ? topicOf(event.q) : event.k === "finished" ? event.topic : null;
  const pack = topicId ? await packOf(who, topicId) : null;
  try {
    const waiting = await transact(["meta", "events", "done", "passes", "sessions"], "readwrite", async ({ meta, events, done, passes, sessions }) => {
      const seq = Number((await meta.get("seq")) ?? 0) + 1;
      await meta.put(seq, "seq");
      await events.put({ owner: who.owner, seq, event: { ...tidy(event), seq, at } as OfflineEvent });
      if (event.k === "answer") {
        await done.put({ owner: who.owner, topicId: topicOf(event.q), q: event.q });
        const question = pack?.questions.find((entry) => entry.id === event.q);
        if (question && event.session && event.src === "practice") {
          const answers = (await sessions.get([who.owner, event.session]))?.answers ?? {};
          // The first answer is the one that counts, as on the server.
          if (!(event.q in answers)) await sessions.put({ owner: who.owner, session: event.session, answers: { ...answers, [event.q]: gradePackQuestion(question, event).correct } });
        }
      }
      if (event.k === "finished") {
        const answers = (await sessions.get([who.owner, event.session]))?.answers ?? {};
        const score = checkpointScore(event.topic, answers, (id) => pack?.questions.filter((question) => subtopicOf(question.id) === id).length ?? 0);
        if (score !== null && pack?.passMark != null && score >= pack.passMark) await passes.put({ owner: who.owner, topicId: event.topic });
        await sessions.remove([who.owner, event.session]);
      }
      return events.count([who.owner]);
    });
    setState({ waiting });
  } catch (error) {
    console.warn("[offline] an answer could not be kept:", error instanceof Error ? error.name : error);
    if (isFull(error)) setState({ problem: "full" });
    return;
  }
  announce();
  sendSoon();
}

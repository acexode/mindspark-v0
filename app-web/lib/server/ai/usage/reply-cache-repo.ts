import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { lt, sql } from "drizzle-orm";
import type { Db } from "@/lib/server/db/client";
import { aiReplyCache } from "@/lib/server/db/schema";

/** A model reply that is the same for every student, stored under a hash of its whole prompt. */
export interface CachedReply {
  key: string;
  feature: string;
  promptVersion: string;
  /** The provider that wrote it, so the page can label it as it would a fresh reply. */
  source: string;
  reply: string;
}

export interface ReplyCacheRepo {
  /** The entry if present and younger than `maxAgeMs`; counts a hit. */
  get(key: string, maxAgeMs: number): Promise<CachedReply | null>;
  put(entry: CachedReply): Promise<void>;
  /** Drops entries older than `maxAgeMs`; returns how many. */
  prune(maxAgeMs: number): Promise<number>;
}

type FileEntry = CachedReply & { createdAt: string; hits: number };

/** The file store keeps at most this many replies, dropping the oldest. */
const FILE_MAX_ENTRIES = 3000;

export function createFileReplyCacheRepo(dataDir: () => string): ReplyCacheRepo {
  const file = () => path.join(dataDir(), "ai-reply-cache.json");
  const readAll = (): Record<string, FileEntry> => {
    if (!existsSync(file())) return {};
    try {
      return JSON.parse(readFileSync(file(), "utf-8")) as Record<string, FileEntry>;
    } catch {
      return {};
    }
  };
  const writeAll = (entries: Record<string, FileEntry>) => {
    mkdirSync(dataDir(), { recursive: true });
    const kept = Object.values(entries)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, FILE_MAX_ENTRIES);
    const tmp = `${file()}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(Object.fromEntries(kept.map((e) => [e.key, e])))}\n`);
    renameSync(tmp, file());
  };
  const fresh = (entry: FileEntry, maxAgeMs: number) => Date.now() - Date.parse(entry.createdAt) < maxAgeMs;

  return {
    get: async (key, maxAgeMs) => {
      const entries = readAll();
      const entry = entries[key];
      if (!entry || !fresh(entry, maxAgeMs)) return null;
      entry.hits += 1;
      writeAll(entries);
      return { key: entry.key, feature: entry.feature, promptVersion: entry.promptVersion, source: entry.source, reply: entry.reply };
    },
    put: async (entry) => writeAll({ ...readAll(), [entry.key]: { ...entry, createdAt: new Date().toISOString(), hits: 0 } }),
    prune: async (maxAgeMs) => {
      const entries = readAll();
      const stale = Object.values(entries).filter((e) => !fresh(e, maxAgeMs));
      stale.forEach((e) => delete entries[e.key]);
      if (stale.length > 0) writeAll(entries);
      return stale.length;
    },
  };
}

export function createDbReplyCacheRepo(getDb: () => Promise<Db>): ReplyCacheRepo {
  const cutoff = (maxAgeMs: number) => new Date(Date.now() - maxAgeMs).toISOString();
  return {
    get: async (key, maxAgeMs) => {
      const db = await getDb();
      const [row] = await db
        .update(aiReplyCache)
        .set({ hits: sql`${aiReplyCache.hits} + 1` })
        .where(sql`${aiReplyCache.key} = ${key} and ${aiReplyCache.createdAt} > ${cutoff(maxAgeMs)}`)
        .returning();
      return row ? { key: row.key, feature: row.feature, promptVersion: row.promptVersion, source: row.source, reply: row.reply } : null;
    },
    put: async (entry) => {
      await (await getDb())
        .insert(aiReplyCache)
        .values(entry)
        .onConflictDoUpdate({ target: aiReplyCache.key, set: { reply: entry.reply, source: entry.source, createdAt: sql`now()`, hits: 0 } });
    },
    prune: async (maxAgeMs) => {
      const rows = await (await getDb()).delete(aiReplyCache).where(lt(aiReplyCache.createdAt, cutoff(maxAgeMs))).returning({ key: aiReplyCache.key });
      return rows.length;
    },
  };
}

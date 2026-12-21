import "server-only";
import { byMode } from "@/lib/server/db/by-mode";
import { getDb } from "@/lib/server/db/client";
import { fileDataDir } from "@/lib/server/db/config";
import type { ProfileEraser } from "@/lib/server/erasure/types";
import { createDbReplyCacheRepo, createFileReplyCacheRepo } from "./reply-cache-repo";
import { createDbUsageRepo, createFileUsageRepo } from "./usage-repo";

/**
 * Where online model usage and shared replies are kept: `.dev-data/ai-usage.json` and `.dev-data/ai-reply-cache.json`
 * by default, the `ai_usage` and `ai_reply_cache` tables with `MINDSPARK_STORE=db`.
 */
export const usageRepo = byMode({
  file: () => createFileUsageRepo(fileDataDir),
  db: () => createDbUsageRepo(getDb),
});

export const replyCacheRepo = byMode({
  file: () => createFileReplyCacheRepo(fileDataDir),
  db: () => createDbReplyCacheRepo(getDb),
});

/**
 * Usage counts' part in deleting a student (lib/server/erasure). Only a full deletion runs it: "Start again" keeps the
 * day's counts, so starting again cannot reset an allowance.
 */
export const usageEraser: ProfileEraser = {
  name: "ai-usage",
  holdsWhat: "how many online model calls the student made each day, with tokens and estimated cost (no text)",
  tables: ["ai_usage"],
  erase: (id) => usageRepo().removeProfile(id),
  holds: (id) => usageRepo().hasProfile(id),
};

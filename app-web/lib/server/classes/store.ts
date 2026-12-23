import { byMode } from "@/lib/server/db/by-mode";
import { getDb } from "@/lib/server/db/client";
import { fileDataDir } from "@/lib/server/db/config";
import type { ClassRepo } from "./class-repo";
import { createDbClassRepo } from "./db-repo";
import { createFileClassRepo } from "./file-repo";

/** Classes in whichever storage this server uses. Call it through teacher.ts and sitting.ts, which check who is asking. */
export const classRepo = byMode<ClassRepo>({ file: () => createFileClassRepo(fileDataDir), db: () => createDbClassRepo(getDb) });

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { and, count, eq, sql } from "drizzle-orm";
import type { Db } from "@/lib/server/db/client";
import { materials } from "@/lib/server/db/schema";
import type { StoredMaterial } from "./store";

/** Raw per-profile material persistence; the rules (limits, patches, chat trimming) are in store.ts. */
export interface MaterialRepo {
  /** In no particular order. */
  list(profileId: string): Promise<StoredMaterial[]>;
  count(profileId: string): Promise<number>;
  insert(profileId: string, material: StoredMaterial): Promise<void>;
  /** Changes one material as a unit; returns the new value, or null (and writes nothing) when missing or when `change` returns null. */
  modify(profileId: string, id: string, change: (current: StoredMaterial) => StoredMaterial | null): Promise<StoredMaterial | null>;
  remove(profileId: string, id: string): Promise<boolean>;
  clear(profileId: string): Promise<void>;
}

export function createFileMaterialRepo(dataDir: () => string): MaterialRepo {
  const dir = () => path.join(dataDir(), "materials");
  const fileFor = (profileId: string) => path.join(dir(), `${profileId.replace(/[^A-Za-z0-9_-]/g, "")}.json`);
  const readAll = (profileId: string): StoredMaterial[] => {
    const file = fileFor(profileId);
    if (!existsSync(file)) return [];
    try {
      return JSON.parse(readFileSync(file, "utf-8")) as StoredMaterial[];
    } catch {
      return [];
    }
  };
  const writeAll = (profileId: string, all: StoredMaterial[]) => {
    mkdirSync(dir(), { recursive: true });
    writeFileSync(fileFor(profileId), `${JSON.stringify(all, null, 2)}\n`, { mode: 0o600 });
  };

  return {
    list: async (profileId) => readAll(profileId),
    count: async (profileId) => readAll(profileId).length,
    insert: async (profileId, material) => writeAll(profileId, [...readAll(profileId), material]),
    modify: async (profileId, id, change) => {
      const all = readAll(profileId);
      const index = all.findIndex((m) => m.id === id);
      if (index === -1) return null;
      const next = change(all[index]);
      if (!next) return null;
      all[index] = next;
      writeAll(profileId, all);
      return next;
    },
    remove: async (profileId, id) => {
      const all = readAll(profileId);
      const next = all.filter((m) => m.id !== id);
      if (next.length === all.length) return false;
      writeAll(profileId, next);
      return true;
    },
    clear: async (profileId) => rmSync(fileFor(profileId), { force: true }),
  };
}

export function createDbMaterialRepo(getDb: () => Promise<Db>): MaterialRepo {
  const one = (profileId: string, id: string) => and(eq(materials.profileId, profileId), eq(materials.id, id));

  return {
    list: async (profileId) => {
      const rows = await (await getDb()).select({ data: materials.data }).from(materials).where(eq(materials.profileId, profileId));
      return rows.map((row) => row.data as StoredMaterial);
    },
    count: async (profileId) => {
      const [row] = await (await getDb()).select({ n: count() }).from(materials).where(eq(materials.profileId, profileId));
      return row?.n ?? 0;
    },
    insert: async (profileId, material) => {
      await (await getDb()).insert(materials).values({ profileId, id: material.id, data: material, createdAt: material.createdAt });
    },
    modify: async (profileId, id, change) => {
      const db = await getDb();
      return db.transaction(async (tx) => {
        const [row] = await tx.select({ data: materials.data }).from(materials).where(one(profileId, id)).for("update");
        if (!row) return null;
        const next = change(row.data as StoredMaterial);
        if (!next) return null;
        await tx.update(materials).set({ data: next, updatedAt: sql`now()` }).where(one(profileId, id));
        return next;
      });
    },
    remove: async (profileId, id) => {
      const deleted = await (await getDb()).delete(materials).where(one(profileId, id)).returning({ id: materials.id });
      return deleted.length > 0;
    },
    clear: async (profileId) => {
      await (await getDb()).delete(materials).where(eq(materials.profileId, profileId));
    },
  };
}

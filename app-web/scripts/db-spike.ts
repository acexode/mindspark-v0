/**
 * PGlite spike: proves Postgres-in-WebAssembly runs here, persists to a folder, survives a reopen, and runs the
 * same Drizzle schema and migrations the hosted (Neon) database uses. Prints timings and the folder size.
 *
 *   npm run db:spike                # in a temporary folder, removed afterwards
 *   npm run db:spike -- --keep      # keep the folder and print where it is
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { openPglite } from "../lib/server/db/client";
import { evidenceEvents, profiles } from "../lib/server/db/schema";

function folderBytes(dir: string): number {
  return readdirSync(dir).reduce((total, name) => {
    const full = path.join(dir, name);
    const stat = statSync(full);
    return total + (stat.isDirectory() ? folderBytes(full) : stat.size);
  }, 0);
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

async function main(): Promise<void> {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), "mindspark-spike-")), "db");
  const manifest = path.join(process.cwd(), "node_modules", "@electric-sql", "pglite", "package.json");
  const { version } = JSON.parse(readFileSync(manifest, "utf-8")) as { version: string };
  console.log(`node ${process.version} on ${process.platform}/${process.arch}, @electric-sql/pglite ${version}`);

  let started = Date.now();
  let handle = await openPglite(dir);
  console.log(`first open + migrations: ${Date.now() - started} ms`);

  started = Date.now();
  const rows = Array.from({ length: 1000 }, (_, i) => ({
    id: `ev-${i}`,
    profileId: `p-${i % 50}`,
    at: new Date(Date.UTC(2026, 11, 1) + i * 60_000).toISOString(),
    kind: "answer",
    payload: { questionId: `q${i}`, correct: i % 3 !== 0 },
  }));
  await handle.db.insert(evidenceEvents).values(rows);
  await handle.db.insert(profiles).values({ id: "p-1", data: { preferredName: "Spike", xp: 10 } });
  console.log(`1000 evidence rows + 1 profile written: ${Date.now() - started} ms`);
  await handle.close();

  started = Date.now();
  handle = await openPglite(dir);
  console.log(`reopen (persisted folder, migrations already applied): ${Date.now() - started} ms`);
  const [profile] = await handle.db.select().from(profiles).where(eq(profiles.id, "p-1"));
  const events = await handle.db.select({ id: evidenceEvents.id }).from(evidenceEvents).where(eq(evidenceEvents.profileId, "p-7"));
  console.log(`after reopen: profile ${JSON.stringify(profile?.data)}, ${events.length} events for p-7`);
  const result: unknown = await handle.db.execute("select version()");
  const versionRows = result && typeof result === "object" && "rows" in result && Array.isArray(result.rows) ? result.rows : [];
  console.log(JSON.stringify(versionRows[0]));
  await handle.close();

  console.log(`folder size: ${mb(folderBytes(dir))}`);
  if (process.argv.includes("--keep")) console.log(`kept: ${dir}`);
  else rmSync(path.dirname(dir), { recursive: true, force: true });
  if (!profile || events.length !== 20) throw new Error("Spike failed: data did not survive the reopen.");
  console.log("PGlite spike passed.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

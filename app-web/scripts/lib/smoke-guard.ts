/**
 * Whether `npm run db:smoke` may write to the database it was given. It signs up a throwaway account, writes a profile,
 * a tutor key and a mock, then deletes them: harmless on a test branch, and still not something to do to production.
 *
 * A Neon connection string does not carry the branch's name (the host is a random endpoint id), so the guard reads the
 * parts a person chooses: the database name and the role. One of them must say what the branch is for (dev, test,
 * staging, smoke, preview, qa, ci, sandbox) and neither may say prod/production/live/main. Otherwise the run is refused
 * unless `--i-know-this-is-not-production` is passed. With no DATABASE_URL the smoke test uses a fresh PGlite folder.
 */
export const NOT_PRODUCTION_FLAG = "--i-know-this-is-not-production";

const TEST_LABEL = /(?:^|[^a-z0-9])(dev|develop|development|test|testing|staging|stage|smoke|preview|qa|ci|sandbox)(?:[^a-z0-9]|$)/i;
const PRODUCTION_LABEL = /(?:^|[^a-z0-9])(prod|production|live|main|primary)(?:[^a-z0-9]|$)/i;

export type SmokeTarget = { driver: "pglite" } | { driver: "postgres"; database: string; role: string; host: string };

export type SmokeDecision = { ok: true; target: SmokeTarget } | { ok: false; reason: string };

export function decideSmokeTarget(databaseUrl: string | undefined, args: readonly string[]): SmokeDecision {
  const url = databaseUrl?.trim();
  if (!url) return { ok: true, target: { driver: "pglite" } };

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, reason: "DATABASE_URL is not a connection string this script can read." };
  }
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  const role = decodeURIComponent(parsed.username);
  const target: SmokeTarget = { driver: "postgres", database, role, host: parsed.hostname };
  if (args.includes(NOT_PRODUCTION_FLAG)) return { ok: true, target };

  const names = [database, role];
  if (names.some((name) => PRODUCTION_LABEL.test(name))) {
    return { ok: false, reason: `The database "${database}" or role "${role}" looks like production. Point DATABASE_URL at a Neon test branch.` };
  }
  if (names.some((name) => TEST_LABEL.test(name))) return { ok: true, target };
  return {
    ok: false,
    reason:
      `Can't tell that "${database}" on ${parsed.hostname} is not production: Neon connection strings do not carry the branch name. ` +
      `Use a database or role on the test branch whose name says so (e.g. mindspark_smoke), or, after checking the branch in the Neon console, pass ${NOT_PRODUCTION_FLAG}.`,
  };
}

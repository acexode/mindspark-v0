/**
 * The browser journeys for schools and parents: `npm run test:e2e:schools [-- playwright options]`. Starts from an empty
 * PGlite folder, makes the owner's account (nobody can become one from a browser) and a teacher's from before schools,
 * then hands over to Playwright.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "mindspark-e2e-schools-"));
const env = {
  ...process.env,
  E2E_STORE: "db",
  E2E_DATA_DIR: dir,
  MINDSPARK_STORE: "db",
  MINDSPARK_DATA_DIR: dir,
  MINDSPARK_DB_DIR: path.join(dir, "db"),
  DATABASE_URL: "",
  /** The journeys log in with these (tests/e2e/schools). Good only for the folder made above. */
  E2E_OWNER_EMAIL: "owner@mindspark.test",
  MINDSPARK_OWNER_PASSWORD: "first harmattan slip",
  /** A teacher from before schools, with the same first password. */
  E2E_OLD_TEACHER: "mrs.adeyemi",
};
const run = (command: string) => spawnSync(command, { env, stdio: "inherit", shell: true }).status ?? 1;

let status = run(`npm run -s owner -- ${env.E2E_OWNER_EMAIL} --create "Mindspark Owner"`);
if (status === 0) status = run(`npx tsx --conditions=react-server scripts/e2e-old-teacher.ts ${env.E2E_OLD_TEACHER} "Mrs Adeyemi"`);
if (status === 0) status = run(["npx playwright test", ...process.argv.slice(2).map((a) => JSON.stringify(a))].join(" "));
rmSync(dir, { recursive: true, force: true });
process.exit(status);

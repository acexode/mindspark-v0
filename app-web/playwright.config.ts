import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * Where the e2e server keeps its file store. A few journeys set up state a fresh guest cannot reach quickly (an
 * unlocked topic) by editing the guest's profile here, so the specs need to know it. With E2E_BASE_URL, start that
 * server with MINDSPARK_DATA_DIR set to the same folder (and MINDSPARK_STORE=file).
 *
 * Schools and parents need the database, so their journeys (tests/e2e/schools) have a run of their own against a PGlite
 * folder made afresh each time: `npm run test:e2e:schools` (scripts/e2e-schools.ts), which also makes the owner's account.
 */
const schools = process.env.E2E_STORE === "db";
const dataDir = process.env.E2E_DATA_DIR ?? path.join(os.tmpdir(), schools ? "mindspark-e2e-schools" : "mindspark-e2e-data");
process.env.E2E_DATA_DIR = dataDir;

/** Two checkouts can run their journeys at the same time, each on its own port. */
const port = process.env.E2E_PORT ?? "3100";

export default defineConfig({
  testDir: schools ? "./tests/e2e/schools" : "./tests/e2e",
  testIgnore: schools ? undefined : "**/schools/**",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [["list"]],
  // The dev server builds each page the first time it is opened, which can take most of a minute. Ceilings, not waits.
  timeout: 240_000,
  expect: { timeout: 60_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? `http://127.0.0.1:${port}`,
    trace: "on-first-retry",
    // Each test onboards afresh; a shared session would leak state between them.
    storageState: { cookies: [], origins: [] },
  },
  // E2E_CHANNEL=msedge (or chrome) runs on an installed browser when Playwright's own Chromium is not downloaded.
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], channel: process.env.E2E_CHANNEL || undefined } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        // E2E_BUILT=1 runs on the last `npm run build`: much faster, and no dev server to run out of memory half way.
        command: `npm run ${process.env.E2E_BUILT ? "start" : "dev"} -- --port ${port}`,
        url: `http://127.0.0.1:${port}`,
        reuseExistingServer: !process.env.CI && !schools,
        timeout: 120_000,
        // No online model: journeys must pass offline (the Teach Me Back quick check, deterministic hints) and never
        // spend money. An empty value wins over .env.local, which Next only reads for variables that are unset.
        env: { ...process.env, CONTENT_DEV_CACHE_MS: "3600000", OPENAI_API_KEY: "", CLOUD_AI_API_KEY: "", MINDSPARK_STORE: schools ? "db" : "file", MINDSPARK_DATA_DIR: dataDir, ...(schools ? { DATABASE_URL: "", MINDSPARK_DB_DIR: path.join(dataDir, "db") } : {}) } as Record<string, string>,
      },
});

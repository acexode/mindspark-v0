import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * Where the e2e server keeps its file store. A few journeys set up state a fresh guest cannot reach quickly (an
 * unlocked topic) by editing the guest's profile here, so the specs need to know it. With E2E_BASE_URL, start that
 * server with MINDSPARK_DATA_DIR set to the same folder (and MINDSPARK_STORE=file).
 */
const dataDir = process.env.E2E_DATA_DIR ?? path.join(os.tmpdir(), "mindspark-e2e-data");
process.env.E2E_DATA_DIR = dataDir;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [["list"]],
  timeout: 60_000,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100",
    trace: "on-first-retry",
    // Each test onboards afresh; a shared session would leak state between them.
    storageState: { cookies: [], origins: [] },
  },
  // E2E_CHANNEL=msedge (or chrome) runs on an installed browser when Playwright's own Chromium is not downloaded.
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], channel: process.env.E2E_CHANNEL || undefined } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run dev -- --port 3100",
        url: "http://127.0.0.1:3100",
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        // No online model: journeys must pass offline (the Teach Me Back quick check, deterministic hints) and never
        // spend money. An empty value wins over .env.local, which Next only reads for variables that are unset.
        env: { ...process.env, OPENAI_API_KEY: "", CLOUD_AI_API_KEY: "", MINDSPARK_STORE: "file", MINDSPARK_DATA_DIR: dataDir } as Record<string, string>,
      },
});

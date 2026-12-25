import { realpathSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

/** The nearest folder holding both the app and its packages, which in a git worktree are linked from somewhere else. */
function packageRoot(): string {
  const modules = realpathSync("node_modules");
  let dir = process.cwd();
  while (path.relative(dir, modules).startsWith("..")) dir = path.dirname(dir);
  return dir;
}

/** One name for each build, shared by the pages and the offline worker (app/sw.js), which goes by it to replace the old one. */
const build = (process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ?? "b") + Date.now().toString(36);

const nextConfig: NextConfig = {
  // Written into the code when it is built, so it is the same for as long as that build runs.
  env: { MINDSPARK_BUILD: build },
  // PGlite loads its WebAssembly and data files from its own package folder, so it must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  // The school journeys open many pages in turn. Without this the dev server forgets each one after a minute and builds it
  // again, which on a busy laptop takes longer than the page it interrupts.
  ...(process.env.E2E_STORE === "db" ? { onDemandEntries: { maxInactiveAge: 60 * 60 * 1000, pagesBufferLength: 100 } } : {}),
  // Only for the Windows package (scripts/package-windows.ts): everything the server needs, gathered in one folder.
  // No outputFileTracingExcludes: Next matches them anywhere in a path, and "data/" took next/dist/lib/metadata/ with it.
  ...(process.env.MINDSPARK_PACKAGE === "1" ? { output: "standalone" as const, outputFileTracingRoot: packageRoot(), eslint: { ignoreDuringBuilds: true } } : {}),
  experimental: {
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
};

export default nextConfig;

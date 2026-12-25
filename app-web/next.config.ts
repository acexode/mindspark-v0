import { realpathSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

/** Copied into the package by its own script, or not wanted there at all. Left in, the tracer would gather them page by page. */
const LEFT_OUT = ["./content/**", "./data/**", "./public/**", "./drafting/**", "./tests/**", "./reports/**", "./windows/**", "./scripts/**", "./.dev-data/**", "./.env*"];

/** The nearest folder holding both the app and its packages, which in a git worktree are linked from somewhere else. */
function packageRoot(): string {
  const modules = realpathSync("node_modules");
  let dir = process.cwd();
  while (path.relative(dir, modules).startsWith("..")) dir = path.dirname(dir);
  return dir;
}

const nextConfig: NextConfig = {
  // PGlite loads its WebAssembly and data files from its own package folder, so it must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  // The school journeys open many pages in turn. Without this the dev server forgets each one after a minute and builds it
  // again, which on a busy laptop takes longer than the page it interrupts.
  ...(process.env.E2E_STORE === "db" ? { onDemandEntries: { maxInactiveAge: 60 * 60 * 1000, pagesBufferLength: 100 } } : {}),
  // Only for the Windows package (scripts/package-windows.ts): everything the server needs, gathered in one folder.
  ...(process.env.MINDSPARK_PACKAGE === "1" ? { output: "standalone" as const, outputFileTracingRoot: packageRoot(), outputFileTracingExcludes: { "*": LEFT_OUT }, eslint: { ignoreDuringBuilds: true } } : {}),
  experimental: {
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
};

export default nextConfig;

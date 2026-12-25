/**
 * Makes the folder that sets Mindspark up on a Windows computer with no internet, no Node and no npm: copy it to a memory
 * stick, and double-click "Set up Mindspark.cmd" on the other computer. Run it on Windows, with data/content.db in place.
 *
 *   npm run package:windows                       builds, then writes dist/windows/Mindspark-<version>
 *   npm run package:windows -- --no-build         uses the build that is there (it must be a package build)
 *   npm run package:windows -- --out <folder> --node <node.exe> --node-licence <file>
 */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as wait } from "node:timers/promises";
import { build } from "esbuild";
import { findSecrets, readSecretValues } from "./package/secrets";

const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const HERE = process.cwd();
const say = (text: string) => console.log(text);
const MB = 1024 ** 2;

function sizeOf(at: string): number {
  if (!existsSync(at)) return 0;
  const info = statSync(at);
  return info.isDirectory() ? readdirSync(at).reduce((sum, name) => sum + sizeOf(path.join(at, name)), 0) : info.size;
}

/** `next.config.ts` keeps the app and its packages at their places under one root, which in a worktree is not the app's own. */
function gatherServer(app: string): void {
  const standalone = path.join(HERE, ".next", "standalone");
  const modules = realpathSync("node_modules");
  let root = HERE;
  while (path.relative(root, modules).startsWith("..")) root = path.dirname(root);
  const built = path.join(standalone, path.relative(root, HERE));
  if (!existsSync(path.join(built, "server.js"))) throw new Error("There is no package build here. Run this without --no-build.");
  for (const name of ["server.js", "package.json", ".next"]) cpSync(path.join(built, name), path.join(app, name), { recursive: true, dereference: true });
  cpSync(path.join(standalone, path.relative(root, modules)), path.join(app, "node_modules"), { recursive: true, dereference: true });
}

/** The lessons for university courses, as one plain file: the program folder can't be written to once it is installed. */
function copyLessons(app: string): void {
  const from = path.join(HERE, "data", "content.db");
  if (!existsSync(from)) throw new Error("data/content.db is missing, and with it the university courses. Restore it first (SETUP.md).");
  mkdirSync(path.join(app, "data"), { recursive: true });
  const to = path.join(app, "data", "content.db");
  const db = new DatabaseSync(from);
  db.exec(`VACUUM INTO '${to.replaceAll("'", "''")}'`);
  db.close();
  const copy = new DatabaseSync(to);
  copy.exec("PRAGMA journal_mode = DELETE");
  copy.close();
}

/** Starts what was made, with its own Node and nothing else, as another computer would. */
async function tryIt(program: string, version: string): Promise<void> {
  const dir = mkdtempSync(path.join(tmpdir(), "mindspark-try-"));
  const port = 3190 + Math.floor(Math.random() * 100);
  const env = { SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, NODE_ENV: "production", MINDSPARK_MODE: "hub", MINDSPARK_STORE: "db", MINDSPARK_DATA_DIR: dir, CONTENT_DB_READONLY: "1", PORT: String(port), HOSTNAME: "127.0.0.1" } as const;
  const options = { cwd: path.join(program, "app"), env };
  const node = path.join(program, "node", "node.exe");
  const tool = spawnSync(node, ["hub.cjs", "copy"], { ...options, encoding: "utf-8" });
  if (tool.status !== 0) throw new Error(`The server's tools don't run:\n${tool.stderr.slice(0, 800)}`);
  const server = spawn(node, ["server.js"], { ...options, stdio: ["ignore", "ignore", "pipe", "ipc"] });
  let wrote = "";
  server.stderr!.on("data", (chunk: Buffer) => (wrote += chunk.toString()));
  try {
    for (let tries = 0; ; tries += 1) {
      const answer = await fetch(`http://127.0.0.1:${port}/api/health`).then((r) => r.json() as Promise<{ version: string }>, () => null);
      if (answer?.version === version) break;
      if (tries > 60 || server.exitCode !== null) throw new Error(`What was made does not start:\n${wrote.slice(0, 800)}`);
      await wait(500);
    }
    const page = await fetch(`http://127.0.0.1:${port}/server/set-up`);
    if (page.status !== 200) throw new Error(`Its first page answered ${page.status}:\n${wrote.slice(0, 800)}`);
  } finally {
    const gone = new Promise((done) => server.once("exit", done));
    if (server.connected) server.send("mindspark:stop");
    await Promise.race([gone, wait(12_000)]);
    server.kill();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
}

async function main() {
  if (process.platform !== "win32") throw new Error("Make the Windows package on Windows: it takes this computer's node.exe.");
  if (!process.argv.includes("--no-build")) {
    say("Building (a few minutes)…");
    const made = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], { env: { ...process.env, MINDSPARK_PACKAGE: "1", NEXT_TELEMETRY_DISABLED: "1" }, stdio: "inherit" });
    if (made.status !== 0) throw new Error("The build failed.");
  }
  const { version: number } = JSON.parse(readFileSync("package.json", "utf-8")) as { version: string };
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf-8" }).trim();
  const changed = git("status", "--porcelain", "--untracked-files=no") !== "";
  // Every package has its own version, so the set-up can tell that the new one is the one answering.
  const version = `${number}+${git("rev-parse", "--short", "HEAD")}${changed ? "-changed" : ""}`;
  const out = path.resolve(arg("--out") ?? path.join("dist", "windows", `Mindspark-${number}`));
  if (existsSync(out) && !existsSync(path.join(out, "program")) && readdirSync(out).length > 0) throw new Error(`${out} has something else in it.`);
  rmSync(out, { recursive: true, force: true });
  const program = path.join(out, "program");
  const app = path.join(program, "app");
  mkdirSync(app, { recursive: true });

  say("Gathering the app…");
  gatherServer(app);
  cpSync(path.join(HERE, ".next", "static"), path.join(app, ".next", "static"), { recursive: true });
  for (const name of ["public", "content", path.join("lib", "server", "db", "migrations")]) cpSync(path.join(HERE, name), path.join(app, name), { recursive: true });
  cpSync(path.join(HERE, "drafting"), path.join(app, "drafting"), { recursive: true, filter: (from) => !/[\\/](\.venv|__pycache__|tests)([\\/]|$)/.test(from) });
  copyLessons(app);
  writeFileSync(path.join(app, "build.json"), `${JSON.stringify({ version, built: new Date().toISOString().slice(0, 10) }, null, 2)}\n`);

  // The server's own jobs, in one file. PGlite stays a package of its own: it loads its database engine from its folder.
  await build({ entryPoints: ["scripts/hub.ts"], outfile: path.join(app, "hub.cjs"), bundle: true, platform: "node", format: "cjs", target: "node22", conditions: ["react-server"], external: ["@electric-sql/pglite", "@electric-sql/pglite/*"], logLevel: "error", minifySyntax: true });

  say("Adding Node and the set-up…");
  const node = path.resolve(arg("--node") ?? process.execPath);
  mkdirSync(path.join(program, "node"));
  cpSync(node, path.join(program, "node", "node.exe"));
  const licence = [arg("--node-licence"), path.join(path.dirname(node), "LICENSE"), path.join("windows", "node-licence.txt")].find((f): f is string => !!f && existsSync(f));
  if (licence) cpSync(licence, path.join(program, "node", "LICENSE.txt"));
  cpSync(path.join("windows", "tools"), path.join(program, "tools"), { recursive: true });
  cpSync(path.join("windows", "setup"), path.join(program, "setup"), { recursive: true });
  cpSync(path.join("windows", "setup"), path.join(out, "setup"), { recursive: true });
  cpSync(path.join("public", "favicon.ico"), path.join(program, "mindspark.ico"));
  cpSync(path.join("windows", "Set up Mindspark.cmd"), path.join(out, "Set up Mindspark.cmd"));
  cpSync(path.join("..", "docs", "school-server-guide.md"), path.join(out, "Guide for schools.txt"));

  say("Looking for anything secret…");
  // The settings of this computer too: a build reads them, and one could end up in a page.
  const known = readSecretValues([".env.local", ".env", path.join(path.dirname(realpathSync("node_modules")), ".env.local")]);
  const found = findSecrets(out, known, [path.join("program", "node", "node.exe")]);
  if (found.length > 0) {
    rmSync(out, { recursive: true, force: true });
    throw new Error(`The package was deleted, because it had something secret in it:\n${found.map((f) => `  ${f.file}: ${f.what}`).join("\n")}`);
  }

  say("Trying it…");
  await tryIt(program, version);

  const parts = { "the app": path.join(app, ".next"), "its packages": path.join(app, "node_modules"), "lessons and questions": path.join(app, "content"), "university lessons": path.join(app, "data"), "pictures and sounds": path.join(app, "public"), Node: path.join(program, "node") };
  say(`\nVersion ${version}\n${out}\n`);
  for (const [what, at] of Object.entries(parts)) say(`  ${what.padEnd(22)} ${(sizeOf(at) / MB).toFixed(0).padStart(4)} MB`);
  say(`  ${"in all".padEnd(22)} ${(sizeOf(out) / MB).toFixed(0).padStart(4)} MB`);
  if (!licence) say("\nBefore giving this to anybody: Node's licence was not on this computer. Save LICENSE from the Node release you use as\nwindows/node-licence.txt, or name it with --node-licence, and run this again.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

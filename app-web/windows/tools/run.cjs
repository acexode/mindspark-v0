/**
 * Keeps an installed Mindspark running: starts the app with the settings of this computer, starts it again if it stops, and
 * writes a log that cannot grow for ever. Used by the desktop shortcut on a laptop and by the start-up task on a school's
 * server. Plain Node with nothing to install.
 *
 *   node.exe tools\run.cjs            keep it running
 *   node.exe tools\run.cjs --stop     ask the one that is running to stop, and wait until it has
 */
const { spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const PROGRAM = path.resolve(__dirname, "..");
const ROOT = path.dirname(PROGRAM);
const LOG_BYTES = 5 * 1024 * 1024;
const LOGS_KEPT = 3;
/** The app says this when another program is using the school's work (lib/server/hub/start.ts). */
const IN_USE = 3;

const PIPE = `\\\\.\\pipe\\mindspark-run-${createHash("sha256").update(ROOT.toLowerCase()).digest("hex").slice(0, 24)}`;

/** Lines of NAME=value, as in .env files. Lines starting with # are notes. */
function readSettings(file) {
  const found = {};
  if (!fs.existsSync(file)) return found;
  for (const line of fs.readFileSync(file, "utf-8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (match) found[match[1]] = match[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return found;
}

/** Where everything is on this computer. The tools beside this file use it too. */
function settingsOf() {
  const { kind, port } = JSON.parse(fs.readFileSync(path.join(ROOT, "mindspark.json"), "utf-8").replace(/^\uFEFF/, ""));
  const data = path.join(ROOT, "data");
  const server = kind === "server";
  const own = readSettings(path.join(ROOT, "settings.env"));
  const python = path.join(ROOT, "drafting-venv", "Scripts", "python.exe");
  const env = {
    ...(fs.existsSync(python) ? { DRAFTING_PYTHON: python } : {}),
    // Before ours, so that a line in settings.env can add an online model but never move anybody's work somewhere else.
    ...own,
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    MINDSPARK_MODE: server ? "hub" : "desktop",
    MINDSPARK_STORE: server || own.MINDSPARK_STORE === "db" ? "db" : "file",
    MINDSPARK_DATA_DIR: data,
    MINDSPARK_DB_DIR: path.join(data, "db"),
    MINDSPARK_COPIES_DIR: path.join(ROOT, "copies"),
    CONTENT_DB_PATH: path.join(PROGRAM, "app", "data", "content.db"),
    CONTENT_DB_READONLY: "1",
    DATABASE_URL: "",
    PORT: String(port),
    // A laptop answers itself only. A server answers the school.
    HOSTNAME: server ? "0.0.0.0" : "127.0.0.1",
    // Checking a password takes a whole core for a moment. With threads for all but one, a class logs in side by side and
    // pages are still served (lib/server/auth/password.ts leaves two for files).
    UV_THREADPOOL_SIZE: String(Math.min(17, Math.max(4, os.availableParallelism() + 1))),
    // Phones keep their connection between pages instead of making a new one each time.
    KEEP_ALIVE_TIMEOUT: "65000",
  };
  return { kind, port, env };
}

/* ------------------------------------------------------------ the log */

const LOG = path.join(ROOT, "logs", "mindspark.log");

function turnLogs() {
  for (let i = LOGS_KEPT; i >= 1; i -= 1) {
    const from = i === 1 ? LOG : `${LOG}.${i - 1}`;
    try {
      if (fs.existsSync(from)) fs.renameSync(from, `${LOG}.${i}`);
    } catch {
      // Open in somebody's Notepad: it is written over next time.
    }
  }
}

function log(text) {
  try {
    fs.mkdirSync(path.dirname(LOG), { recursive: true });
    if (fs.existsSync(LOG) && fs.statSync(LOG).size > LOG_BYTES) turnLogs();
    fs.appendFileSync(LOG, text);
  } catch {
    // A full disk must not stop lessons.
  }
}
const note = (text) => log(`${new Date().toISOString()} [launcher] ${text}\n`);

/* ------------------------------------------------------------ the app */

let child = null;
let stopping = false;
let quickFailures = 0;

/** How much the app may write in a minute, so a fault that repeats can't wear out the disk. */
const PER_MINUTE = 256 * 1024;
let written = 0;
setInterval(() => (written = 0), 60_000).unref();

function start(settings) {
  const began = Date.now();
  const app = path.join(PROGRAM, "app");
  child = spawn(process.execPath, ["server.js"], { cwd: app, env: { ...process.env, ...settings.env }, windowsHide: true, stdio: ["ignore", "pipe", "pipe", "ipc"] });
  note(`started ${child.pid}`);
  for (const stream of [child.stdout, child.stderr]) {
    stream.on("data", (chunk) => {
      if (written < PER_MINUTE) log(chunk);
      written += chunk.length;
    });
  }
  child.once("error", (error) => note(`could not start: ${error.message}`));
  child.once("close", (code) => {
    note(`stopped with ${code}`);
    child = null;
    if (stopping) return process.exit(0);
    quickFailures = Date.now() - began < 60_000 ? quickFailures + 1 : 0;
    // At once the first time; if it keeps failing, less and less often, but never giving up.
    const pause = code === IN_USE ? 5_000 : Math.min(60_000, 1_000 * 2 ** quickFailures);
    setTimeout(() => !stopping && start(settings), pause);
  });
}

function stop() {
  if (stopping) return;
  stopping = true;
  if (!child) return process.exit(0);
  const now = child;
  if (now.connected) now.send("mindspark:stop");
  setTimeout(() => now.kill(), 12_000).unref();
}

/* ------------------------------------------------- one at a time, and stopping it */

function askToStop() {
  return new Promise((resolve) => {
    const socket = net.connect(PIPE, () => socket.write("stop"));
    let there = true;
    socket.on("error", () => {
      there = false;
    });
    // The pipe closes when the launcher has gone, and it goes only after the app has.
    socket.on("close", () => resolve(there));
    setTimeout(() => (socket.destroy(), resolve(there)), 20_000).unref();
  });
}

/* ------------------------------------------------- the tutor on a laptop */

const answers = (url) =>
  new Promise((resolve) => {
    const request = http.get(url, { timeout: 2_500 }, (response) => (response.resume(), resolve(true)));
    request.on("error", () => resolve(false));
    request.on("timeout", () => (request.destroy(), resolve(false)));
  });

/** If Ollama is on this laptop, starts it and has it load the model now, so the first question doesn't wait for that. */
async function wakeTutor(env) {
  const base = (env.OLLAMA_BASE_URL || "http://localhost:11434").replace(/\/+$/, "");
  const program = (process.env.PATH || "").split(";").concat(path.join(process.env.LOCALAPPDATA || "", "Programs", "Ollama")).map((dir) => path.join(dir.replace(/"/g, ""), "ollama.exe")).find((file) => path.isAbsolute(file) && fs.existsSync(file));
  if (!(await answers(`${base}/api/tags`))) {
    if (!program) return;
    note("starting Ollama");
    // Kept in memory while Mindspark runs, and quicker at reading a long question on an ordinary laptop.
    const wake = spawn(program, ["serve"], { detached: true, windowsHide: true, stdio: "ignore", env: { ...process.env, OLLAMA_KEEP_ALIVE: "-1", OLLAMA_FLASH_ATTENTION: "1", OLLAMA_KV_CACHE_TYPE: "q8_0" } });
    wake.on("error", () => undefined);
    wake.unref();
    for (let i = 0; i < 20 && !(await answers(`${base}/api/tags`)); i += 1) await new Promise((done) => setTimeout(done, 1_000));
  }
  const request = http.request(`${base}/api/generate`, { method: "POST", headers: { "content-type": "application/json" } }, (response) => response.resume());
  request.on("error", () => undefined);
  request.end(JSON.stringify({ model: env.OLLAMA_MODEL || "llama3.2:3b", keep_alive: -1 }));
}

/* ------------------------------------------------------------ */

function main() {
  if (process.argv.includes("--stop")) return void askToStop().then((there) => console.log(there ? "Mindspark has stopped." : "Mindspark was not running."));
  const door = net.createServer((socket) => {
    socket.on("error", () => undefined);
    socket.on("data", (said) => String(said).startsWith("stop") && stop());
  });
  door.once("error", () => {
    // Another launcher has it: that one is enough.
    process.exit(0);
  });
  door.listen(PIPE, () => {
    const settings = settingsOf();
    start(settings);
    if (settings.kind !== "server") void wakeTutor(settings.env);
  });
}

module.exports = { ROOT, PROGRAM, settingsOf, readSettings };
if (require.main === module) main();

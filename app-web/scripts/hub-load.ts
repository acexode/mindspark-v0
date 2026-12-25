/**
 * Can this computer serve a whole class at once? Plays 60 students against the production build on a school server's
 * settings: all log in within a few seconds, open Home and a lesson, answer ten practice questions, then start a class test
 * together and hand it in within a minute. Prints how long people waited and how much memory it took.
 *
 *   npm run build && npm run hub:load
 *   npm run hub:load -- --cores 4            holds the server to four threads, as on a smaller computer (Windows only)
 *   npm run hub:load -- --students 60 --port 3103 --app <folder of a Windows package's app>
 *
 * Everything is in a temporary folder and a server of its own, both removed at the end.
 */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { availableParallelism, cpus, networkInterfaces, tmpdir, totalmem } from "node:os";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { serverAddresses } from "../lib/domain/school-server/address";
import { closeDb } from "../lib/server/db/client";
import { actionIds, Phone } from "./hub-load/browser";
import { Clock } from "./hub-load/clock";
import { makePeople, PASSWORD, type Plan } from "./hub-load/people";

const arg = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const STUDENTS = Number(arg("--students") ?? 60);
const PORT = Number(arg("--port") ?? 3103);
const APP = path.resolve(arg("--app") ?? process.cwd());
const CORES = Math.min(Number(arg("--cores") ?? 64), availableParallelism());
const LETTERS = ["a", "b", "c", "d"];

/** The working set of one process, in MB, as Task Manager shows it. */
function memoryOf(pid: number): number {
  try {
    if (process.platform !== "win32") return Number(execFileSync("ps", ["-o", "rss=", "-p", String(pid)], { encoding: "utf-8" })) / 1024;
    const line = execFileSync("tasklist", ["/FI", `PID eq ${pid}`, "/FO", "CSV", "/NH"], { encoding: "utf-8" });
    return Number((line.split('","').at(-1) ?? "").replace(/\D/g, "")) / 1024;
  } catch {
    return 0;
  }
}

const somewhere = (seconds: number) => wait(Math.random() * seconds * 1000);

async function student(phone: Phone, name: string, plan: Plan, testAt: () => Promise<void>): Promise<void> {
  await somewhere(5);
  const login = await phone.open("Open the log-in page", "/login");
  const to = await phone.send("Log in", login, "/login", { identifier: name, password: PASSWORD });
  if (!to) throw new Error("The log-in was refused");
  await phone.open("Open Home", "/home");
  await somewhere(4);
  await phone.open("Open a lesson", plan.lesson);
  await somewhere(4);
  await phone.open("Open practice", plan.practice);
  for (const question of plan.questions) {
    await wait(1000 + Math.random() * 3000);
    const said = await phone.call("Answer a question", "submitAnswer", plan.practice, [question, { optionId: LETTERS[Math.floor(Math.random() * 4)] }, { surface: "practice", ms: 2000 }]);
    if (!said.includes('"masteryScore"')) throw new Error(`An answer was not marked: ${said.slice(0, 300)}`);
  }
  await testAt();
  const test = `/classes/tests/${plan.test}`;
  await somewhere(5);
  await phone.open("Open the class test", test);
  await phone.call("Start the class test", "startTest", test, [plan.test]);
  await phone.open("See the test's questions", `${test}/sit`);
  const answers: Record<string, string> = {};
  for (let i = 1; i <= 10; i += 1) {
    await wait(1000 + Math.random() * 3000);
    answers[`q${i}`] = LETTERS[Math.floor(Math.random() * 4)]!;
    if (i % 3 === 0) await phone.call("Save test answers", "saveTest", `${test}/sit`, [plan.test, answers, []]);
  }
  const done = await phone.call("Hand the test in", "handInTest", `${test}/sit`, [plan.test, answers, []]);
  if (!done.includes('"ok":true')) throw new Error(`The test was not taken: ${done.slice(0, 300)}`);
}

/** Lets everybody go on once all who are still going have arrived. */
function gate(count: number) {
  let open!: () => void;
  let here = 0;
  const opened = new Promise<void>((resolve) => (open = resolve));
  const arrive = () => {
    here += 1;
    if (here >= count) open();
  };
  return { arrive, pass: () => (arrive(), opened) };
}

async function main() {
  const dir = mkdtempSync(path.join(tmpdir(), "mindspark-load-"));
  const env = { ...process.env, MINDSPARK_MODE: "hub", MINDSPARK_STORE: "db", MINDSPARK_DATA_DIR: dir, MINDSPARK_DB_DIR: path.join(dir, "db"), DATABASE_URL: "", OPENAI_API_KEY: "", CLOUD_AI_API_KEY: "", UV_THREADPOOL_SIZE: String(Math.min(17, Math.max(4, CORES + 1))), KEEP_ALIVE_TIMEOUT: "65000", NODE_ENV: "production" as const, PORT: String(PORT), HOSTNAME: "0.0.0.0" };
  Object.assign(process.env, env);
  console.log(`Making ${STUDENTS} students…`);
  const plan = await makePeople(STUDENTS);
  await closeDb();

  const packaged = path.resolve(process.cwd()) !== APP;
  const server = packaged
    ? spawn(path.join(APP, "..", "node", "node.exe"), ["server.js"], { cwd: APP, env, stdio: ["ignore", "ignore", "inherit", "ipc"] })
    : spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT), "-H", "0.0.0.0"], { cwd: APP, env, stdio: ["ignore", "ignore", "inherit", "ipc"] });
  if (CORES < availableParallelism()) execFileSync("powershell", ["-NoProfile", "-Command", `(Get-Process -Id ${server.pid}).ProcessorAffinity = ${2 ** CORES - 1}`]);
  let peak = 0;
  const watch = setInterval(() => (peak = Math.max(peak, memoryOf(server.pid!))), 3000);
  try {
    const cards = Object.entries(networkInterfaces()).flatMap(([name, list]) => (list ?? []).filter((i) => i.family === "IPv4" && !i.internal).map((i) => ({ name, address: i.address })));
    const base = `http://${serverAddresses(cards)[0]?.address ?? "127.0.0.1"}:${PORT}`;
    const began = performance.now();
    for (;;) {
      if (await fetch(`${base}/api/health`).then((r) => r.ok, () => false)) break;
      if (performance.now() - began > 120_000 || server.exitCode !== null) throw new Error("The server did not start.");
      await wait(300);
    }
    console.log(`Started in ${((performance.now() - began) / 1000).toFixed(1)} s, at ${base}. Memory at rest: ${memoryOf(server.pid!).toFixed(0)} MB.`);

    const actions = actionIds(path.join(APP, ".next", "static"));
    const clock = new Clock();
    const testStart = gate(STUDENTS);
    const from = performance.now();
    let gaveUp = 0;
    await Promise.all(
      plan.names.map(async (name) => {
        let reached = false;
        try {
          await student(new Phone(base, actions, clock), name, plan, () => ((reached = true), testStart.pass()));
        } catch (error) {
          gaveUp += 1;
          console.error(`${name}: ${error instanceof Error ? `${error.message} ${(error.cause as { code?: string } | undefined)?.code ?? ""}` : String(error)}`);
          if (!reached) testStart.arrive();
        }
      }),
    );
    console.log(`\n${clock.table()}\n`);
    console.log(`${STUDENTS} students in ${((performance.now() - from) / 1000).toFixed(0)} s; ${gaveUp} could not finish. Most memory: ${peak.toFixed(0)} MB.`);
    console.log(`On ${cpus()[0]?.model.trim()}, ${CORES} of ${availableParallelism()} threads, ${(totalmem() / 1024 ** 3).toFixed(0)} GB.`);
    if (gaveUp > 0 || clock.failures > 0) process.exitCode = 1;
  } finally {
    clearInterval(watch);
    const gone = new Promise((done) => server.once("exit", done));
    // The way the launcher stops it, so the database closes properly.
    if (server.connected) server.send("mindspark:stop");
    await Promise.race([gone, wait(15_000)]);
    server.kill();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

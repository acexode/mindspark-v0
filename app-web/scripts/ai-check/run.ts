/**
 * Asks the real online models the questions in `cases/` whose right answers are known, through the app's own code,
 * and prints how often each feature was right, what it cost and how long it took. It spends money on the operator's
 * key (a full run is under $1), so it is never part of the test suite.
 *
 *   npm run ai:check -- --feature theory-marking,homework-solve --model gpt-5.6-luna --repeat 3 --out <folder>
 *
 * With no --model each feature is asked on the model it uses in the app. The key is OPENAI_API_KEY, from the
 * environment or from the file named by --env-file (default .env.local). Whole replies are written to --out.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { extractJson } from "@/lib/domain/ai/structured";
import { costMicros } from "@/lib/domain/ai-usage/prices";
import { tutorProviders } from "@/lib/server/ai/providers";
import { homeworkFeatures } from "./homework";
import { JUDGE_MODEL } from "./judge";
import { markingFeatures } from "./marking";
import { tutorFeature } from "./tutor";
import type { Outcome } from "./types";
import { writingFeatures } from "./writing";

const FEATURES = [...homeworkFeatures, ...markingFeatures, ...writingFeatures, tutorFeature];
const { values: args } = parseArgs({
  options: { feature: { type: "string" }, only: { type: "string" }, model: { type: "string" }, repeat: { type: "string", default: "3" }, out: { type: "string" }, tag: { type: "string" }, "env-file": { type: "string", default: ".env.local" }, budget: { type: "string", default: "1" } },
});

interface Spent {
  micros: number;
  calls: number;
}
let total = 0;
let judging = 0;

/** Counts every call's tokens from the provider's own reply. The case running alone in its own async context owns them. */
const running = new AsyncLocalStorage<Spent>();

function count(body: { model?: string; usage?: { prompt_tokens?: number; completion_tokens?: number } }, asked: string, spent: Spent | undefined): void {
  const cost = costMicros(asked, body.usage?.prompt_tokens ?? 0, body.usage?.completion_tokens ?? 0);
  total += cost;
  const said = (body as { choices?: Array<{ message?: { content?: string } }> }).choices?.[0]?.message?.content;
  if (args.out && said && said.trim().startsWith("{") && !extractJson(said).ok) appendFileSync(path.join(args.out, "unreadable.txt"), `--- ${asked}\n${said}\n`);
  if (asked === JUDGE_MODEL) judging += cost;
  else if (spent) {
    spent.micros += cost;
    spent.calls += 1;
  }
}

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const request = typeof init?.body === "string" ? (JSON.parse(init.body) as { model?: string; stream?: boolean }) : {};
  if (!request.model) return realFetch(input, init);
  if (total > Number(args.budget) * 1e6) throw new Error("The spending limit for this run is reached.");
  const spent = running.getStore();
  const model = request.model;
  const response = await realFetch(input, init);
  const copy = response.clone();
  if (!response.ok) console.warn(`${model}: ${response.status} ${(await copy.text()).slice(0, 200)}`);
  else if (!request.stream) count((await copy.json()) as Parameters<typeof count>[0], model, spent);
  else
    void copy.text().then((text) => {
      const last = text.split("\n").reverse().find((l) => l.startsWith("data: {") && l.includes('"usage":{'));
      if (last) count(JSON.parse(last.slice(6)) as Parameters<typeof count>[0], model, spent);
    });
  return response;
};

function readKey(): string {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY;
  const file = args["env-file"]!;
  const line = existsSync(file) ? readFileSync(file, "utf8").split(/\r?\n/).find((l) => l.startsWith("OPENAI_API_KEY=")) : undefined;
  if (!line) throw new Error("OPENAI_API_KEY is not set.");
  return line.slice("OPENAI_API_KEY=".length).replace(/["']/g, "").trim();
}

const middle = (numbers: number[]) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)] ?? 0;

async function main(): Promise<void> {
  process.env.OPENAI_API_KEY = readKey();
  const wanted = args.feature?.split(",");
  const repeat = Number(args.repeat);
  for (const feature of FEATURES.filter((f) => !wanted || wanted.includes(f.name))) {
    const env = { OPENAI_API_KEY: process.env.OPENAI_API_KEY, ...(args.model ? { OPENAI_TUTOR_MODEL: args.model, OPENAI_HELPER_MODEL: args.model, OPENAI_CAREFUL_MODEL: args.model } : {}) };
    const providers = tutorProviders(env, undefined, undefined, feature.tier).filter((p) => p.name === "ai");
    const checks = (await feature.checks()).filter((c) => !args.only || c.id.includes(args.only));
    const jobs = checks.flatMap((check) => Array.from({ length: repeat }, (_, i) => ({ check, i })));
    const results: Array<{ id: string; trap: boolean; ms: number; spent: Spent; outcome: Outcome }> = [];
    const next = async (): Promise<void> => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        const { check } = job;
        const spent: Spent = { micros: 0, calls: 0 };
        const started = Date.now();
        const outcome = await running.run(spent, () => check.run(providers)).catch((error: Error): Outcome => ({ right: false, notes: [`failed: ${error.message}`], detail: null }));
        results.push({ id: check.id, trap: check.trap, ms: Date.now() - started, spent, outcome });
      }
    };
    await Promise.all(Array.from({ length: 4 }, next));
    await new Promise((resolve) => setTimeout(resolve, 200));

    const model = providers[0]!.modelId;
    const judged = results.filter((r) => r.outcome.right !== null);
    const right = judged.filter((r) => r.outcome.right).length;
    const parts = results.reduce((sum, r) => [sum[0]! + (r.outcome.score?.[0] ?? 0), sum[1]! + (r.outcome.score?.[1] ?? 0)], [0, 0]);
    const cost = results.reduce((sum, r) => sum + r.spent.micros, 0) / results.length / 1e6;
    const first = results.flatMap((r) => (r.outcome.firstWordMs ? [r.outcome.firstWordMs] : []));
    console.log(
      `\n${feature.name} on ${model}: ${right} of ${judged.length} right${judged.length < results.length ? ` (${results.length - judged.length} to read)` : ""}${parts[1]! > 0 ? `, ${parts[0]} of ${parts[1]} parts` : ""}; $${cost.toFixed(5)} each, ${(middle(results.map((r) => r.ms)) / 1000).toFixed(1)} s${first.length > 0 ? `, first word ${(middle(first) / 1000).toFixed(1)} s` : ""}`,
    );
    for (const check of checks) {
      const mine = results.filter((r) => r.id === check.id);
      const slips = mine.filter((r) => r.outcome.notes.length > 0);
      if (slips.length > 0) console.log(`  ${check.trap ? "*" : " "} ${check.id}: ${slips.map((r) => r.outcome.notes.join("; ")).join(" | ")}`);
    }
    if (args.out) {
      mkdirSync(args.out, { recursive: true });
      writeFileSync(path.join(args.out, `${feature.name}.${args.tag ?? model}.json`), JSON.stringify(results, null, 1));
    }
  }
  console.log(`\nSpent about $${(total / 1e6).toFixed(3)}${judging > 0 ? `, of which $${(judging / 1e6).toFixed(3)} on ${JUDGE_MODEL} reading replies` : ""}.`);
}

void main();

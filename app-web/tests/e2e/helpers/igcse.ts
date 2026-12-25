import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { editProfile } from "./guest";

const SLOW = { timeout: 120_000 };

interface Part {
  label: string;
  marks: number;
  answer: { kind: string; value?: string; values?: string[]; correct?: number };
  working: Array<{ code: string; marks: number }>;
}
export interface Written {
  id: string;
  calculator: string;
  parts: Part[];
}

/** Every written question with its key, read from the content files as the server reads them. */
export function writtenQuestions(): Map<string, Written> {
  const root = path.join(process.cwd(), "content", "subjects", "igcse-mathematics", "topics");
  const files = readdirSync(root, { recursive: true, encoding: "utf-8" }).filter((f) => f.endsWith(".papers.json"));
  const all = files.flatMap((f) => (JSON.parse(readFileSync(path.join(root, f), "utf-8")) as { questions: Written[] }).questions);
  return new Map(all.map((q) => [q.id, q]));
}

/** A signed-up student in the second IGCSE year. The class is set in the profile: choosing it is another journey's work. */
export async function signUpIgcse(page: Page): Promise<void> {
  await page.goto("/signup", SLOW);
  await page.getByText("Secondary school student").click();
  await page.getByLabel("Your name").fill("Mei Exam");
  await page.getByLabel("Choose a username").fill(`igcse_${Date.now()}`);
  await page.getByLabel("Password", { exact: true }).fill("Local-e2e-only-1");
  await page.locator('input[name="terms"]').check();
  await page.locator('input[name="guardian"]').check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/onboarding**", SLOW);
  const id = (await page.context().cookies()).find((c) => c.name === "mindspark-session")?.value;
  expect(id).toBeTruthy();
  editProfile(id!, (profile) => Object.assign(profile, { classLevel: "IGCSE2", educationLevel: "secondary", selectedSubjectIds: ["sec.igcse-mathematics"], onboarded: true }));
}

/** The question on screen, from the id of its first answer box or option. */
export async function questionOnScreen(page: Page, bank: Map<string, Written>): Promise<Written | null> {
  const box = page.locator(".ig-q input").first();
  if ((await box.count()) === 0) return null;
  const key = (await box.getAttribute("type")) === "radio" ? await box.getAttribute("name") : await box.getAttribute("id");
  return bank.get(key!.split("/")[0]!) ?? null;
}

export const boxFor = (page: Page, q: Written, part: Part, i = 0) => page.locator(`[id="${q.id}/${part.label}/${i}"]`);

/** Types the right answer to a part, as the content file writes it. */
export async function answerPart(page: Page, q: Written, part: Part): Promise<void> {
  const { answer } = part;
  if (answer.kind === "choice") await page.locator(`[name="${q.id}/${part.label}/0"]`).nth(answer.correct!).check();
  const values = answer.kind === "numbers" ? answer.values! : answer.value ? [answer.value] : [];
  for (const [i, value] of values.entries()) await boxFor(page, q, part, i).fill(value);
}

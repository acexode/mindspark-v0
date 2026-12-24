import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { leastSquares, type Point } from "../../../lib/domain/labs/fit";

/**
 * A student working a virtual practical through the page alone: what they read comes off the bench on the screen, and
 * what they write goes in through the table and the boxes. Only the multiple choice answers come from the content file.
 */
type Lab = {
  prediction: { correctOptionId: string };
  conclusion: Array<{ id: string; kind: "mcq" | "short"; correctOptionId?: string; modelAnswer?: string }>;
};

export function labFile(slug: string): Lab {
  return JSON.parse(readFileSync(path.join(process.cwd(), "content/labs", `${slug}.json`), "utf-8")) as Lab;
}

/** Picks an answer by its label: the radio itself is drawn over. */
async function choose(page: Page, question: string, option: string): Promise<void> {
  const radio = page.locator(`input[name="${question}"][value="${option}"]`);
  await page.locator(".lab-option", { has: radio }).click();
  await expect(radio).toBeChecked();
}

/** From the first screen to an open bench. */
export async function setUpBench(page: Page, lab: Lab): Promise<void> {
  await page.getByRole("button", { name: "Set up the bench" }).click();
  await choose(page, "prediction", lab.prediction.correctOptionId);
  await page.getByRole("button", { name: "Lock in my prediction" }).click();
  await expect(page.locator(".lab-predicted")).toBeVisible();
}

const cell = (page: Page, row: number, column: string) => page.locator(`#cell-${row}-${column}`);

export async function readCell(page: Page, row: number, column: string): Promise<number> {
  await expect(cell(page, row, column)).not.toHaveValue("");
  return Number((await cell(page, row, column).inputValue()).replace("−", "-"));
}

/** Writes a worked-out value, rounded as the column asks (its placeholder shows how many places). */
export async function workOut(page: Page, row: number, column: string, value: number): Promise<void> {
  const box = cell(page, row, column);
  const places = ((await box.getAttribute("placeholder")) ?? "").split(".")[1]?.length ?? 0;
  await box.fill(value.toFixed(places));
}

export async function checkReadings(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Check my readings" }).click();
  await expect(page.getByText("Every reading checks out against the apparatus.")).toBeVisible();
}

/** The points of the graph, as they stand in the table. */
export async function plotted(page: Page, rows: number, x: string, y: string): Promise<Point[]> {
  const points: Point[] = [];
  for (let r = 0; r < rows; r += 1) points.push({ x: await readCell(page, r, x), y: await readCell(page, r, y) });
  return points;
}

export const bestLine = (points: Point[]) => leastSquares(points)!;

/** Types one value worked out from the graph and expects it to be right first time. */
export async function giveValue(page: Page, id: string, value: number, places: number): Promise<void> {
  const item = page.locator(".lab-calc", { has: page.locator(`#calc-${id}`) });
  await page.locator(`#calc-${id}`).fill(value.toFixed(places));
  await item.getByRole("button", { name: "Check" }).click();
  await expect(item, `${id}: ${value}`).toHaveAttribute("data-state", "ok");
}

/** Answers the conclusion, marks it against the guide and finishes; returns the mark in per cent. */
export async function conclude(page: Page, lab: Lab): Promise<number> {
  for (const [i, q] of lab.conclusion.entries()) {
    if (q.kind === "mcq") await choose(page, `q-${q.id}`, q.correctOptionId ?? "");
    else await page.getByLabel(`Your answer to question ${i + 1}`).fill(q.modelAnswer ?? "");
  }
  await page.getByRole("button", { name: "Show the marking guide" }).click();
  await expect(page.locator(".mark-guide").first()).toBeVisible();
  for (const point of await page.locator(".mark-guide__point label").all()) await point.click();
  await page.getByRole("button", { name: "Finish and save the experiment" }).click();
  await expect(page.locator(".lab-summary")).toBeVisible();
  return Number(((await page.locator(".lab-summary__pct").textContent()) ?? "").replace("%", ""));
}

/* ------------------------------------------------------------------------------------------- the metre bridge */

/** Finds the balance point for each known resistance by halving the wire between a left and a right swing. */
export async function balanceBridge(page: Page): Promise<void> {
  const needle = page.locator(".brg-meter strong");
  const jockey = page.getByRole("slider", { name: /Jockey/ });
  const touch = async (mm: number) => {
    await jockey.fill(String(mm / 10));
    await expect(needle).toHaveText(/^The needle/);
    return (await needle.textContent()) ?? "";
  };
  for (let r = 1; r <= 6; r += 1) {
    await page.locator(".lab-picks").getByText(String(r), { exact: true }).click();
    // Protected first: the needle must swing opposite ways near the two ends.
    await page.getByLabel(/Protective resistor in/).check();
    const nearLeft = /right/.test(await touch(50)) ? "right" : "left";
    expect(await touch(950)).toContain(nearLeft === "right" ? "left" : "right");
    await page.getByLabel(/Protective resistor in/).uncheck();
    let [low, high] = [50, 950];
    for (let tries = 0; tries < 12; tries += 1) {
      const middle = Math.round((low + high) / 2);
      const says = await touch(middle);
      if (says === "The needle stays on zero") break;
      if (says.includes(nearLeft)) low = middle;
      else high = middle;
    }
    await expect(needle).toHaveText("The needle stays on zero");
    await page.getByRole("button", { name: "Write R and l in the table" }).click();
    const l = await readCell(page, r - 1, "balance");
    await workOut(page, r - 1, "rest", 100 - l);
    await workOut(page, r - 1, "ratio", l / (100 - l));
    if (r === 5) await page.getByRole("button", { name: "Add a row" }).click();
  }
}

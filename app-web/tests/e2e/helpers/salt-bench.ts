import { expect, type Page } from "@playwright/test";

/**
 * Salt analysis as a student does it: do a step, see what the tube shows, and choose the observation and the inference
 * that go with it. Each line: the step's button, what the bench says is seen, what to write, what it tells you.
 */
type Line = [step: string, seen: RegExp, observation: string, inference: string];

const LINES: Line[] = [
  ["Add water and shake", /clear, like water/, "Dissolves to a colourless solution", "Soluble salt; Cu²⁺, Fe²⁺ and Fe³⁺ absent"],
  ["Hold the salt in the flame", /golden yellow/, "Golden-yellow flame", "Na⁺ present"],
  ["Hold the salt in the flame", /pinkish purple/, "Lilac flame", "K⁺ present"],
  ["Hold the salt in the flame", /stays as it was/, "No special colour", "Cu²⁺, Ca²⁺, Na⁺ and K⁺ absent"],
  ["Add a few drops", /No solid forms/, "No precipitate", "NH₄⁺, Na⁺ or K⁺ may be present"],
  ["Add excess", /still clear/, "Still no precipitate", "NH₄⁺, Na⁺ or K⁺ may be present"],
  ["Warm, with damp red litmus at the mouth", /turns blue/, "Choking gas that turns damp red litmus blue", "NH₄⁺ present: the gas is ammonia"],
  ["Warm, with damp red litmus at the mouth", /stays red/, "No gas that changes the litmus", "NH₄⁺ absent"],
  ["Add dilute HCl", /Bubbles rush up/, "Effervescence: a colourless gas with no smell", "CO₃²⁻ may be present"],
  ["Add dilute HCl", /Nothing happens/, "No visible change", "CO₃²⁻, SO₃²⁻ and Pb²⁺ absent"],
  ["Pass the gas into lime water", /cloudy white/, "The lime water turns milky", "CO₃²⁻ present: the gas is CO₂"],
  ["Hold dichromate paper in the gas", /stays orange/, "The paper stays orange", "SO₃²⁻ absent: the gas is not SO₂"],
  ["Add BaCl₂(aq)", /white solid forms/, "White precipitate", "SO₄²⁻, SO₃²⁻ or CO₃²⁻ present"],
  ["Add BaCl₂(aq)", /No solid forms/, "No precipitate", "SO₄²⁻ absent"],
  ["Add excess dilute HCl", /still there/, "The precipitate does not dissolve", "SO₄²⁻ confirmed"],
  ["Add excess dilute HCl", /fades away/, "The precipitate dissolves", "SO₃²⁻ or CO₃²⁻ present"],
  ["Add AgNO₃(aq)", /white solid forms/, "White precipitate", "Cl⁻, SO₃²⁻ or CO₃²⁻ present"],
  ["Add AgNO₃(aq)", /colour of cream/, "Cream precipitate", "Br⁻ present"],
  ["Add AgNO₃(aq)", /yellow solid forms/, "Pale yellow precipitate", "I⁻ present"],
  ["Add AgNO₃(aq)", /No solid forms/, "No precipitate", "Cl⁻, Br⁻ and I⁻ absent"],
  ["Add dilute nitric acid", /fades away/, "The precipitate dissolves", "SO₃²⁻ or CO₃²⁻ present"],
  ["Add dilute nitric acid", /still there/, "The precipitate does not dissolve", "the ion of the step before"],
  ["Filter, wash, add excess ammonia", /fades away/, "The precipitate dissolves", "Cl⁻ confirmed"],
  ["Filter, wash, add excess ammonia", /thins a little/, "Only a little of the precipitate dissolves", "Br⁻ confirmed"],
  ["Filter, wash, add excess ammonia", /still there/, "The precipitate does not dissolve", "I⁻ confirmed"],
];

const SILVER_COLOUR: Record<string, string> = { "White precipitate": "Cl⁻ present", "Cream precipitate": "Br⁻ present", "Pale yellow precipitate": "I⁻ present" };
const IONS = { Na: ["Na⁺", 1], K: ["K⁺", 1], NH4: ["NH₄⁺", 1], Cl: ["Cl⁻", 1], Br: ["Br⁻", 1], I: ["I⁻", 1], SO4: ["SO₄²⁻", 2], CO3: ["CO₃²⁻", 2] } as const;
type IonId = keyof typeof IONS;

/** Runs every test on the shelf, writes each step up, checks the notebook and names the salt. Returns its formula. */
export async function analyseSodiumPotassiumSalt(page: Page): Promise<string> {
  await page.getByRole("button", { name: "Describe it in words" }).click();
  const words = page.locator(".salt-figure__words");
  const written = new Map<string, Line>();

  for (const test of await page.locator(".salt-shelf__item").all()) {
    await test.click();
    for (;;) {
      const next = page.locator('.salt-step[data-state="todo"]:enabled').first();
      if (!(await next.count())) break;
      const step = ((await next.textContent()) ?? "").trim();
      await next.click();
      const writeUp = page.getByRole("button", { name: "Write it in my notebook" });
      await expect(writeUp).toBeVisible({ timeout: 15_000 });
      const seen = (await words.textContent()) ?? "";
      const line = LINES.find(([name, look]) => name === step && look.test(seen));
      expect(line, `${step}: ${seen}`).toBeTruthy();
      const colour = written.get("Add AgNO₃(aq)")?.[2] ?? "";
      const inference = step === "Add dilute nitric acid" && /still there/.test(seen) ? SILVER_COLOUR[colour]! : line![3];
      await page.locator(".salt-choices").nth(0).getByText(line![2], { exact: true }).click();
      await page.locator(".salt-choices").nth(1).getByText(inference, { exact: true }).click();
      await writeUp.click();
      written.set(step, [line![0], line![1], line![2], inference]);
    }
  }

  await page.getByRole("button", { name: "Check my notebook" }).click();
  await expect(page.getByText("Every line holds, and together they leave one positive and one negative ion.")).toBeVisible();

  const told = (step: string) => written.get(step)?.[3] ?? "";
  const flame = told("Hold the salt in the flame");
  const cation: IonId = flame.startsWith("Na") ? "Na" : flame.startsWith("K") ? "K" : "NH4";
  const silver = told("Filter, wash, add excess ammonia");
  const anion: IonId = told("Pass the gas into lime water") ? "CO3" : told("Add excess dilute HCl") === "SO₄²⁻ confirmed" ? "SO4" : silver.startsWith("Cl") ? "Cl" : silver.startsWith("Br") ? "Br" : "I";

  await nameIon(page, "The positive ion", IONS[cation][0]);
  await nameIon(page, "The negative ion", IONS[anion][0]);
  if (IONS[anion][1] === 2) await page.getByRole("button", { name: /^One more/ }).first().click();
  const formula = page.locator(".lab-calc", { has: page.locator(".lab-formula") });
  const answer = ((await page.locator(".lab-formula__out").textContent()) ?? "").trim();
  await formula.getByRole("button", { name: "Check" }).click();
  await expect(formula).toHaveAttribute("data-state", "ok");
  return answer;
}

async function nameIon(page: Page, title: string, symbol: string): Promise<void> {
  const part = page.locator("li.lab-calc", { hasText: title });
  await part.locator(".lab-ion", { has: page.locator("strong").getByText(symbol, { exact: true }) }).click();
  await part.getByRole("button", { name: "Check" }).click();
  await expect(part).toHaveAttribute("data-state", "ok");
}

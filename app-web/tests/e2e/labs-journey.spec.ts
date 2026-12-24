import { expect, test } from "@playwright/test";
import { onboardGuest } from "./helpers/guest";
import { balanceBridge, bestLine, checkReadings, conclude, giveValue, labFile, plotted, setUpBench } from "./helpers/labs";
import { analyseSodiumPotassiumSalt } from "./helpers/salt-bench";

/**
 * Two virtual practicals from the first screen to the final mark, worked from what the bench shows: one of measurement
 * (find the balance point, fill the table, plot, work out the resistance) and one of observation (test a salt and name it).
 */
const TIME = Number(process.env.E2E_TEST_MS ?? 600_000);

test.use({ actionTimeout: 20_000 });

test("the metre bridge, from setting up to a full mark", async ({ page }) => {
  test.setTimeout(TIME * 3);
  await onboardGuest(page, "Physics");
  const lab = labFile("physics/metre-bridge");
  await page.goto("/labs/physics/metre-bridge");
  await setUpBench(page, lab);
  await balanceBridge(page);
  await checkReadings(page);
  const { gradient } = bestLine(await plotted(page, 6, "known", "ratio"));
  await giveValue(page, "gradient", gradient, 3);
  await expect(page.getByText("Line of best fit through your points")).toBeVisible();
  await giveValue(page, "resistance", 1 / gradient, 2);
  expect(await conclude(page, lab)).toBe(100);

  // The finished attempt is kept: the subject page shows the mark.
  await page.goto("/library/physics");
  await expect(page.locator("#labs")).toContainText("100%");
});

test("a sodium or potassium salt, tested and named", async ({ page }) => {
  test.setTimeout(TIME * 3);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await onboardGuest(page, "Chemistry");
  const lab = labFile("chemistry/alkali-metal-salts");
  await page.goto("/labs/chemistry/alkali-metal-salts");
  await setUpBench(page, lab);
  expect(await analyseSodiumPotassiumSalt(page)).toMatch(/^(Na|K|NH₄)/);
  expect(await conclude(page, lab)).toBe(100);
});

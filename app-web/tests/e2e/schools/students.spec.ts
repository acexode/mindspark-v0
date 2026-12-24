import { expect, test, type Browser, type Page } from "@playwright/test";
import { logIn, PASSWORD } from "./helpers";

/**
 * A school's class list from a messy paste to a class that is learning. The school and its staff are made beforehand
 * (scripts/e2e-seed-students.ts): Grace Adeyemi runs it, Samuel Sani teaches Mathematics, Ruth Eze is SS2 Gold's class
 * teacher, and Amaka Nwosu already uses Mindspark with an account of their own.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(240_000);

const LIST = [
  "UNITY COLLEGE, KANO\t\t\t\t",
  "S/N\tSurname\tFirst name\tClass\tAdm. No\tPhone",
  "1\tOBI\tada\tSS 2 gold\tUC/1\t08030001001",
  "2\tNwosu\tAmaka\tSS2G\tUC/2\t08030001002",
  "3\tBELLO\tMusa\tS.S.2 (Silver)\tUC/3\t",
  "4\tEze\tTobi\tSS9 Purple\tUC/4\t",
  "5\tObi\tAda\tSS2 Gold\tUC/5\t",
].join("\n");

/** Each person has a browser of their own, as they would. */
async function as(browser: Browser, name: string, password: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await logIn(page, name, password);
  await page.waitForURL((url) => url.pathname !== "/login", { timeout: 60_000 });
  return page;
}

interface Slip {
  username: string;
  password: string;
  link: string;
}
const slips = new Map<string, Slip>();
let newPassword = "";

test("a messy list is read, put right and added", async ({ browser }) => {
  const page = await as(browser, "grace@unity.test", PASSWORD);
  await page.getByRole("link", { name: "Students" }).first().click();
  await page.getByRole("link", { name: "Add students" }).click();
  await page.getByLabel("Paste your list").fill(LIST);
  await page.getByRole("button", { name: "Read the list" }).click();

  await expect(page.getByText("We read 5 students")).toBeVisible();
  await expect(page.getByText("Not kept: S/N, Phone.")).toBeVisible();
  await expect(page.getByText("No class matches “SS9 Purple”.")).toBeVisible();
  // Ada Obi is there twice, so the second is left out unless somebody says otherwise. Tobi needs a class.
  await expect(page.getByRole("button", { name: "Add 3 students" })).toBeVisible();
  await page.getByLabel("Class for Eze Tobi").selectOption({ label: "SS2 Gold" });
  await page.getByRole("button", { name: "Add 4 students" }).click();
  await expect(page.getByRole("heading", { name: "4 students are on your list" })).toBeVisible();
});

test("log-ins are made once parents have been told, and shown once", async ({ browser }) => {
  const page = await as(browser, "grace@unity.test", PASSWORD);
  await page.getByRole("link", { name: "Students" }).first().click();
  await page.getByRole("link", { name: "Make 4 log-ins" }).click();
  const make = page.getByRole("button", { name: "Make 4 slips" });
  await expect(make).toBeDisabled();
  await page.getByRole("checkbox", { name: /told parents/ }).check();
  await make.click();
  await expect(page.getByRole("heading", { name: "4 slips are ready" })).toBeVisible({ timeout: 60_000 });
  for (const slip of await page.locator(".slip").all()) {
    const [username, password] = await slip.locator(".slip__key").allInnerTexts();
    slips.set((await slip.getAttribute("aria-label"))!, { username: username!, password: password!, link: (await slip.locator(".slip__own span").innerText()).replace(/\s/g, "") });
  }
  expect([...slips.keys()].sort()).toEqual(["Bello Musa", "Eze Tobi", "Nwosu Amaka", "Obi Ada"]);
  expect(slips.get("Obi Ada")!.username).toBe("obi.ada");

  // Gone once you leave: nowhere on the student's page.
  page.on("dialog", (dialog) => void dialog.accept());
  await page.getByRole("link", { name: "Finish" }).click();
  await page.getByRole("link", { name: "Obi Ada" }).click();
  await expect(page.getByText("obi.ada", { exact: true })).toBeVisible();
  expect(await page.content()).not.toContain(slips.get("Obi Ada")!.password);
});

test("a student gets in with a slip, chooses a password, and decides about sharing", async ({ browser }) => {
  const { username, password } = slips.get("Obi Ada")!;
  const page = await as(browser, username, password);
  await page.getByLabel("Your new password").fill(PASSWORD);
  await page.getByRole("button", { name: "Save and continue" }).click();
  await page.waitForURL(/privacy\/agree/, { timeout: 60_000 });
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/my-school\/agree/, { timeout: 60_000 });
  await expect(page.getByRole("heading", { name: "Unity College, Kano" })).toBeVisible();

  await page.getByRole("button", { name: "I agree" }).click();
  await expect(page.getByText(/Tick the box to say you agree/)).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByLabel("What should Mindspark call you?").fill("Ada");
  await page.getByRole("button", { name: "I agree" }).click();
  await page.waitForURL(/\/home/, { timeout: 60_000 });

  await page.goto("/profile/who-can-see");
  await expect(page.getByText("Ruth Eze")).toBeVisible();
  await expect(page.getByText("Samuel Sani")).toBeVisible();
  await expect(page.getByText("Your class teacher", { exact: false }).first()).toBeVisible();
});

test("a student who already uses Mindspark joins with their own account", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await page.goto(`/join/school/${slips.get("Nwosu Amaka")!.link}`);
  await expect(page.getByRole("heading", { name: "Join your school" })).toBeVisible();
  await page.getByRole("link", { name: "I have an account" }).click();
  await page.waitForURL(/\/login/);
  await page.waitForLoadState("networkidle");
  await page.locator('input[name="identifier"]').fill("amaka.nwosu");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL(/my-school\/join/, { timeout: 60_000 });
  await expect(page.getByText("The school can never change your password", { exact: false })).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Agree and join" }).click();
  await page.waitForURL(/who-can-see/, { timeout: 60_000 });
  await expect(page.getByText("You're in SS2 Gold at Unity College, Kano.", { exact: false })).toBeVisible();

  // The unused account the school had made for that name is gone, and its slip with it.
  const other = await (await browser.newContext()).newPage();
  await logIn(other, slips.get("Nwosu Amaka")!.username, slips.get("Nwosu Amaka")!.password);
  await expect(other.getByRole("alert").filter({ hasText: "don't match" })).toBeVisible({ timeout: 30_000 });
});

test("the subject teacher has Topics for the class, counting only students who agreed", async ({ browser }) => {
  const page = await as(browser, "samuel@unity.test", PASSWORD);
  await page.getByRole("link", { name: /SS2 Gold Mathematics/ }).first().click();
  await page.getByRole("link", { name: "Topics" }).click();
  await expect(page.getByRole("heading", { name: "Not enough answers yet" })).toBeVisible();
  await expect(page.getByText("2 of 3 students have agreed", { exact: false })).toBeVisible();
});

test("the class teacher makes a new password, and only for an account the school made", async ({ browser }) => {
  const page = await as(browser, "ruth@unity.test", PASSWORD);
  await page.getByRole("link", { name: "Class teacher, SS2 Gold" }).first().click();
  await page.getByRole("link", { name: "Nwosu Amaka" }).click();
  await expect(page.getByText("so the school can't change its password", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "New password" })).toHaveCount(0);
  await page.getByRole("link", { name: "SS2 Gold", exact: true }).click();
  await page.getByRole("link", { name: "Obi Ada" }).click();
  await page.getByRole("button", { name: "New password" }).click();
  await page.getByRole("button", { name: "Make a new password" }).click();
  await expect(page.getByText("This is the only time you'll see it.")).toBeVisible({ timeout: 30_000 });
  newPassword = await page.locator(".slip__key").nth(1).innerText();
});

test("the student is told who did it", async ({ browser }) => {
  const page = await as(browser, slips.get("Obi Ada")!.username, newPassword);
  await page.getByLabel("Your new password").fill(`${PASSWORD} again`);
  await page.getByRole("button", { name: "Save and continue" }).click();
  await page.waitForURL(/\/home/, { timeout: 60_000 });
  const card = page.getByRole("region", { name: "About your account" });
  await expect(card).toContainText("You were given a new one-time password");
  await expect(card).toContainText("Ruth Eze");
  await card.getByRole("button", { name: "OK, thanks" }).click();
  await expect(card).toHaveCount(0);
});

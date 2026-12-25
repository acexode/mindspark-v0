import AxeBuilder from "@axe-core/playwright";
import { test, type Page } from "@playwright/test";
import { expect, firstLogIn, logInAsOwner, OLD_TEACHER, PASSWORD } from "./helpers";

/**
 * A school's first days, five people in five browsers: a principal signs it up and sets it up; the owner approves it after
 * the call; a teacher joins through a link and prepares a test; a teacher with an account from before joins too, and is
 * handed the class with its test; the first one loses it at once.
 */
const SCHOOL = "Crescent College Katsina";
const stamp = Date.now().toString(36);

async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), "nothing cut off at the side").toBeLessThanOrEqual(0);
}

/** Makes the invitation from the staff page and returns its code. */
async function invite(page: Page, home: string, name: string, choose?: () => Promise<void>) {
  await page.goto(`${home}/staff/invite`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Their name").fill(name);
  await choose?.();
  await page.getByRole("button", { name: "Make the invitation" }).click();
  await expect(page.getByRole("heading", { name: `${name}'s invitation is ready` })).toBeVisible({ timeout: 180_000 });
  await accessible(page);
  return (await page.locator(".sch-invite dd.tch-code-inline").innerText()).replace(/\s/g, "");
}

test("a school signs up, is approved, invites its teachers and hands a class over", async ({ page, browser }) => {
  test.setTimeout(1_800_000);
  const someone = async () => (await browser.newContext()).newPage();

  // Signing up.
  await page.goto("/signup");
  await page.getByRole("link", { name: "I run a school" }).click();
  await page.waitForURL("**/signup/school");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Sign the school up" }).click();
  await expect(page.getByText("Enter the school's name.")).toBeVisible({ timeout: 180_000 });
  await page.getByLabel("Name of the school").fill(SCHOOL);
  await page.getByLabel("State").selectOption("Katsina");
  await page.getByLabel("Town").fill("Funtua");
  await page.getByLabel("School's phone number").fill("0803 555 0142");
  await page.getByLabel("Your job at the school").fill("Principal");
  await page.getByLabel("Your name").fill("Mrs Sani");
  await page.getByLabel("Email or username").fill(`sani.${stamp}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await accessible(page);
  await page.getByRole("button", { name: "Sign the school up" }).click();
  await page.waitForURL(/\/school\/[0-9a-f-]+$/, { timeout: 240_000 });
  const home = new URL(page.url()).pathname;

  // Waiting for the call: everything can be set up but people.
  await expect(page.getByText("We'll phone the school on 0803 555 0142")).toBeVisible();
  await accessible(page);
  await page.getByRole("button", { name: "Leave it for later" }).click();
  await expect(page.getByRole("heading", { name: "Which classes do you have?" })).toBeVisible({ timeout: 180_000 });
  for (const level of ["SS1", "SS2"]) await page.getByRole("checkbox", { name: level, exact: true }).check({ force: true });
  await page.getByLabel("Arms or streams in each").fill("Gold, Blue");
  await page.getByRole("button", { name: "Add 4 classes" }).click();
  await expect(page.getByText("4 classes so far")).toBeVisible({ timeout: 180_000 });
  await accessible(page);
  await page.getByRole("button", { name: "That's all of them" }).click();
  await expect(page.getByRole("heading", { name: "What do you teach?" })).toBeVisible({ timeout: 180_000 });
  await page.getByRole("checkbox", { name: "Mathematics", exact: true }).check();
  await page.getByLabel("Another subject").fill("Civic Education");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("checkbox", { name: "Civic Education, SS1" }).uncheck();
  await accessible(page);
  await page.getByRole("button", { name: "Save and go on" }).click();
  // The dates were left for later, so they are the one thing the home page still asks for.
  await expect(page.getByRole("link", { name: /The term has no dates/ })).toBeVisible({ timeout: 180_000 });
  await page.goto(`${home}/staff/invite`);
  await expect(page).toHaveURL(/\/staff$/);
  await expect(page.getByRole("link", { name: "Invite someone" })).toHaveCount(0);
  // The school's page is nobody's who doesn't work there, and the owner's list only the owner's.
  await page.goto("/owner");
  await expect(page.getByRole("heading", { name: "Schools", level: 1 })).toHaveCount(0);

  // The owner, after the call.
  const owner = await someone();
  await logInAsOwner(owner);
  await expect(owner.getByText("Mrs Sani, Principal")).toBeVisible({ timeout: 180_000 });
  await accessible(owner);
  await owner.goto(home);
  await expect(owner.getByText(SCHOOL)).toHaveCount(0);
  await owner.goto("/owner");
  await owner.getByRole("button", { name: `Approve ${SCHOOL}`, exact: true }).click();
  await owner.getByRole("button", { name: "Yes, approve it" }).click();
  await expect(owner.getByRole("rowheader", { name: SCHOOL })).toBeVisible({ timeout: 180_000 });

  // A teacher's invitation, with a class already chosen.
  await page.goto(home);
  await expect(page.getByRole("heading", { name: "Who works here?" })).toBeVisible();
  await expect(page.getByText("We'll phone the school")).toHaveCount(0);
  const code = await invite(page, home, "Mr Bello", async () => {
    await page.getByText("Choose their classes now").click();
    await page.getByRole("checkbox", { name: "Mathematics, SS2 Gold" }).check();
  });
  const bello = await someone();
  await bello.goto(`/join/staff/${code}`);
  await expect(bello.getByRole("heading", { name: `${SCHOOL} invites you to join its staff` })).toBeVisible({ timeout: 180_000 });
  await expect(bello.getByText("Mathematics to SS2 Gold")).toBeVisible();
  await bello.waitForLoadState("networkidle");
  await accessible(bello);
  await bello.getByLabel("Email or username").fill(`bello.${stamp}`);
  await bello.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await bello.getByRole("checkbox").check();
  await bello.getByRole("button", { name: "Create my account and join" }).click();
  await bello.waitForURL("**/teach", { timeout: 240_000 });
  await bello.getByRole("link", { name: /SS2 Gold Mathematics/ }).last().click();
  await bello.waitForURL(/\/teach\/classes\/[0-9a-f-]+$/, { timeout: 240_000 });
  const room = new URL(bello.url()).pathname;

  // The class is the school's: no code, no settings, no new classes, and nothing of the school's own pages.
  await expect(bello.getByText("Join code")).toHaveCount(0);
  await expect(bello.getByRole("link", { name: "Settings" })).toHaveCount(0);
  await accessible(bello);
  for (const [path, lands] of [["/teach/classes/new", /\/teach$/], [`${room}?tab=settings`, /tab=settings$/]] as const) {
    await bello.goto(path);
    await expect(bello).toHaveURL(lands);
    await expect(bello.getByRole("button", { name: /Delete/ })).toHaveCount(0);
  }
  expect((await bello.goto(`${room}/code`))?.status()).toBe(404);
  await bello.goto(home);
  await expect(bello.getByText(SCHOOL)).toHaveCount(0);

  // They have a test ready.
  await bello.goto(`${room}/tests/new`);
  await bello.waitForLoadState("networkidle");
  await bello.getByRole("button", { name: /Algebra/ }).first().click();
  await bello.getByRole("checkbox", { name: /Quadratic Equations/ }).check();
  await bello.getByRole("radio", { name: "5", exact: true }).check({ force: true });
  await bello.getByLabel("Title").fill("Quadratics");
  await bello.getByRole("button", { name: "Choose the questions" }).click();
  await expect(bello.getByRole("heading", { name: "Set this test" })).toBeVisible({ timeout: 180_000 });

  // The link worked once. Someone with an account from before joins with their own, and keeps what they had.
  const adeyemi = await someone();
  await firstLogIn(adeyemi, OLD_TEACHER);
  await adeyemi.goto(`/invited/staff?code=${code}`);
  await expect(adeyemi.getByRole("alert").filter({ hasText: "doesn't work" })).toBeVisible();
  const second = await invite(page, home, "Mrs Adeyemi");
  await adeyemi.goto(`/join/staff/${second}`);
  await adeyemi.getByRole("button", { name: "Join as Mrs Adeyemi" }).click();
  await adeyemi.waitForURL("**/teach", { timeout: 240_000 });
  // By its address: they may have a class of their own with the same name (classes-journey.spec.ts makes one).
  await expect(adeyemi.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(adeyemi.locator(`a[href="${new URL(room, adeyemi.url()).pathname}"]`)).toHaveCount(0);
  expect((await adeyemi.goto(room))?.status()).toBe(404);

  // Handing the class over.
  await page.goto(`${home}/classes`);
  await accessible(page);
  await page.getByRole("link", { name: "SS2 Gold" }).click();
  await page.waitForURL(/\/classes\/[0-9a-f-]+$/, { timeout: 240_000 });
  await page.waitForLoadState("networkidle");
  await accessible(page);
  await page.getByRole("combobox", { name: "Who teaches SS2 Gold Mathematics" }).selectOption({ label: "Mrs Adeyemi" });
  await expect(page.getByRole("dialog").getByText("1 test already set stays with the class")).toBeVisible();
  await page.getByRole("button", { name: "Give it to Mrs Adeyemi" }).click();
  await expect(page.getByRole("combobox", { name: "Who teaches SS2 Gold Mathematics" }).locator("option:checked")).toHaveText("Mrs Adeyemi", { timeout: 180_000 });

  expect((await bello.goto(room))?.status()).toBe(404);
  await bello.goto("/teach");
  await expect(bello.getByRole("heading", { name: "You have no classes yet" })).toBeVisible();
  await expect(bello.getByText("Ask Mrs Sani to give you your classes.")).toBeVisible();
  await accessible(bello);
  await adeyemi.goto(room);
  await expect(adeyemi.getByRole("link", { name: /Quadratics/ })).toBeVisible({ timeout: 180_000 });

  // The only administrator can't walk away; a teacher sent away is out at once.
  await page.goto("/account");
  await accessible(page);
  await page.getByRole("link", { name: "Delete my account" }).click();
  await expect(page.getByRole("heading", { name: `Hand over ${SCHOOL}` })).toBeVisible({ timeout: 180_000 });
  await page.goto(`${home}/staff`);
  await page.getByRole("link", { name: "Mr Bello" }).click();
  await page.waitForURL(/\/staff\/[0-9a-f-]+$/, { timeout: 240_000 });
  await page.waitForLoadState("networkidle");
  await accessible(page);
  await page.getByRole("button", { name: "End their access" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "End their access" }).click();
  await page.waitForURL(/\/staff$/, { timeout: 240_000 });
  await expect(page.getByRole("link", { name: "Mr Bello" })).toHaveCount(0);
  await bello.goto("/teach");
  await expect(bello.getByText("You aren't linked to a school or a child yet.")).toBeVisible({ timeout: 180_000 });

  // And the record says all of it.
  await page.goto(`${home}/settings?tab=record`);
  await expect(page.getByText("Gave SS2 Gold Mathematics to Mrs Adeyemi, who takes over from Mr Bello")).toBeVisible();
  await expect(page.getByText("Phoned the school and approved it")).toBeVisible();
  await accessible(page);
});

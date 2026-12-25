import { test, type Browser, type Page } from "@playwright/test";
import { expect, logIn, PASSWORD } from "./helpers";

/**
 * A day at Hillcrest (scripts/e2e-seed-days.ts): the class teacher takes the register on a phone, a parent sees the day, the
 * head sends a notice, the parent and the student read it, and the head's page shows both and takes the notice back.
 */
test.setTimeout(1_200_000);
const LONG = { timeout: 240_000 };
const SHOTS = process.env.E2E_SHOTS;
const shot = (page: Page, name: string) => (SHOTS ? page.screenshot({ path: `${SHOTS}/days-journey-${name}.png`, fullPage: true }) : Promise.resolve());

async function as(browser: Browser, name: string, width = 1280): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width, height: 844 } })).newPage();
  await logIn(page, name, PASSWORD);
  await page.waitForURL((url) => url.pathname !== "/login", LONG);
  await page.waitForLoadState("networkidle");
  return page;
}

test("the register, the parent, a notice and the head's page", async ({ browser }) => {
  /* On a phone, in front of the class. */
  const peter = await as(browser, "peter@hillcrest.test", 390);
  await peter.goto("/teach");
  const own = peter.locator('a[href^="/teach/school/"]').first();
  await own.waitFor({ state: "attached", ...LONG }); // on a phone the menu is folded away
  await peter.goto(`${(await own.getAttribute("href"))!.split("?")[0]}?tab=register`);
  await peter.waitForLoadState("networkidle");
  const count = peter.locator(".reg-count");
  await expect(count).toContainText("0 absent");
  const row = (name: string) => peter.getByRole("button", { name: new RegExp(`^${name}:`) });
  await row("Pam Lydia").click();
  await expect(count).toContainText("1 late");
  const second = peter.locator(".reg-row").first();
  await second.click();
  await second.click();
  await expect(count).toContainText("1 absent");
  await shot(peter, "register");
  await peter.getByRole("button", { name: "Done" }).click();
  await expect(peter.getByRole("dialog")).toContainText("Pam Lydia");
  await peter.getByRole("dialog").getByRole("button", { name: /save/i }).click();
  await expect(peter.getByRole("heading", { name: "Today's register is taken" })).toBeVisible();
  await peter.reload();
  await expect(peter.getByText(/Peter Gyang, /).first()).toBeVisible();
  await expect(peter.locator(".reg-row")).toHaveCount(0); // nothing to tap by mistake

  /* The parent. */
  const mum = await as(browser, "pam@hillcrest.test", 390);
  await mum.goto("/family");
  await expect(mum.getByRole("heading", { name: "From school" })).toHaveCount(0);
  await mum.getByRole("link", { name: /See how Lydia/ }).first().click();
  await mum.waitForURL(/\/family\/[^/]+$/, LONG);
  await expect(mum.getByRole("heading", { name: "Days in school" })).toBeVisible();
  await expect(mum.locator(".att-days")).toContainText("Late");
  await shot(mum, "parent");

  /* The head writes to parents and students of both her classes. */
  const head = await as(browser, "comfort@hillcrest.test");
  await head.waitForURL(/\/school\/[^/]+/, LONG);
  const school = `/school/${new URL(head.url()).pathname.split("/")[2]}`;
  await head.goto(`${school}/notices/new`);
  await head.waitForLoadState("networkidle");
  await head.getByLabel("Title").fill("Closing day");
  await head.getByLabel("Message").fill("School closes on Friday at noon.\nSee https://example.com for more.");
  await head.getByRole("radio", { name: "Only some" }).check({ force: true });
  await head.getByRole("button", { name: "See it as they will" }).click();
  await expect(head.getByText("Choose at least one class.")).toBeVisible();
  await head.getByRole("checkbox", { name: "JSS1" }).check({ force: true });
  await head.getByRole("checkbox", { name: "SS2" }).check({ force: true });
  await head.getByRole("button", { name: "See it as they will" }).click();
  await expect(head.getByRole("button", { name: "Send it now" })).toBeVisible();
  await expect(head.getByText(/and 1 parent can open it/)).toBeVisible();
  await shot(head, "preview");
  await head.getByRole("button", { name: "Send it now" }).click();
  await head.waitForURL(/notices\?sent=1/, LONG);
  await expect(head.getByText(/Nobody has opened it yet/)).toBeVisible();

  /* Read once each, by a parent of two and by a student who hasn't agreed to share. */
  await mum.goto("/family");
  await mum.waitForLoadState("networkidle");
  await expect(mum.locator(".ntc-list > li")).toHaveCount(1);
  await expect(mum.locator(".ntc-new")).toBeVisible();
  await mum.locator(".ntc summary").click();
  await expect(mum.locator(".ntc-body")).toContainText("School closes on Friday at noon.");
  await expect(mum.locator(".ntc-body a")).toHaveCount(0);
  await expect(mum.locator(".ntc-new")).toHaveCount(0);
  await shot(mum, "notice");
  const lydia = await as(browser, "lydia.pam");
  await lydia.goto("/home");
  await expect(lydia.locator(".ntc-title", { hasText: "Closing day" })).toBeVisible();
  await peter.goto("/teach");
  await expect(peter.getByText("Closing day")).toHaveCount(0); // not for staff

  /* The head's page, and the notice taken back. */
  await expect(async () => {
    await head.goto(`${school}/notices`);
    await expect(head.getByText(/^1 of \d+ have opened it$/)).toBeVisible({ timeout: 5_000 });
  }).toPass(LONG);
  await head.goto(school);
  const line = head.locator(".hd-table tbody tr", { hasText: "SS2" });
  await expect(line).toContainText("5 of 6"); // in school today
  await expect(line).toContainText("3 of 4"); // studied, of those who share
  await expect(head.locator(".hd-table")).not.toContainText("Lydia");
  await shot(head, "head");
  await head.goto(`${school}/notices`);
  await head.waitForLoadState("networkidle");
  await head.getByRole("button", { name: /Take back/ }).click();
  await head.getByRole("dialog").getByRole("button", { name: "Take it back" }).click();
  await expect(head.getByText(/^Taken back/)).toBeVisible();
  await mum.goto("/family");
  await expect(mum.getByRole("link", { name: /See how Lydia/ }).first()).toBeVisible();
  await expect(mum.getByText("Closing day")).toHaveCount(0);
});

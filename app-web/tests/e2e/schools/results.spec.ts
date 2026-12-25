import { test, type Browser, type Locator, type Page } from "@playwright/test";
import { expect, logIn, PASSWORD } from "./helpers";

/**
 * A term's results from end to end, at the school scripts/e2e-seed-results.ts makes: an administrator says how the school
 * marks, a teacher types and pastes marks and hands them in, comments on the class, and the administrator approves,
 * publishes and corrects one mark.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(900_000);

const open = async (browser: Browser, email: string): Promise<Page> => {
  const page = await (await browser.newContext()).newPage();
  await logIn(page, email, PASSWORD);
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 240_000 });
  return page;
};
const paste = (cell: Locator, text: string) =>
  cell.evaluate((element, value) => {
    const data = new DataTransfer();
    data.setData("text/plain", value);
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
const cell = (page: Page, row: number, part: number) => page.locator(`[data-cell="${row}-${part}"]`);
/** Follows a link once the page it is on has settled: the dev server can reload a page it has only just compiled. */
const follow = async (page: Page, link: Locator, to: RegExp) => {
  await link.waitFor();
  await page.waitForLoadState("networkidle");
  await link.click();
  await page.waitForURL(to, { timeout: 240_000 });
  await page.waitForLoadState("networkidle");
};
const saved = (page: Page) => expect(page.getByText("Everything is saved")).toBeVisible();

let admin: Page;
let teacher: Page;
test.beforeAll(async ({ browser }) => {
  test.setTimeout(900_000);
  admin = await open(browser, "folake@harmony.test");
  teacher = await open(browser, "tunji@harmony.test");
});
test.afterAll(async () => {
  await admin?.context().close();
  await teacher?.context().close();
});

test("an administrator says how the school marks", async () => {
  await teacher.goto("/teach/results");
  await expect(teacher.getByText("Results can't be entered yet")).toBeVisible();

  await admin.goto("/start");
  await follow(admin, admin.getByRole("link", { name: /Say how the school marks/ }), /tab=results/);
  await expect(admin.getByRole("heading", { name: "How the school marks" })).toBeVisible();
  const senior = admin.getByRole("group", { name: "Senior", exact: true });
  const exam = senior.getByLabel("Exam, out of");
  await exam.fill("50");
  await expect(senior.getByText("90 of 100, 10 still to share out")).toBeVisible();
  await admin.getByRole("button", { name: "Save", exact: true }).click();
  await expect(senior.getByText("The parts add up to 90. They must add up to 100.")).toBeVisible();
  await exam.fill("60");
  await senior.getByLabel(/Place in class/).check();
  await admin.getByRole("button", { name: "Save", exact: true }).click();
  await expect(admin.getByText("Teachers can enter marks this way from now on.")).toBeVisible();
});

test("a teacher types and pastes marks, and loses none when the connection drops", async () => {
  await teacher.goto("/teach");
  await follow(teacher, teacher.getByRole("link", { name: /subjects to hand in/ }), /teach\/results$/);
  await follow(teacher, teacher.getByRole("link", { name: "Physics, SS1 Gold" }), /\/physics$/);
  await expect(teacher.getByRole("button", { name: "Hand in", exact: true })).toBeEnabled();

  // Down a column with Enter, "abs" for someone absent, and one mark that can't be right.
  await cell(teacher, 0, 0).click();
  await teacher.keyboard.type("15");
  await teacher.keyboard.press("Enter");
  await teacher.keyboard.type("abs");
  await teacher.keyboard.press("Enter");
  await expect(cell(teacher, 2, 0)).toBeFocused();
  await expect(cell(teacher, 1, 0)).toHaveValue("Abs");
  await teacher.keyboard.type("25");
  await expect(teacher.getByRole("alert").filter({ hasText: "1st test:" })).toBeVisible();
  await expect(teacher.getByText("1 mark to put right before it can be saved")).toBeVisible();
  await cell(teacher, 2, 0).fill("12");
  await saved(teacher);

  // Two columns from Excel, from the fourth student down; then the exam for everyone.
  await paste(cell(teacher, 3, 0), Array.from({ length: 27 }, (_, i) => `${10 + (i % 9)}\t${8 + (i % 11)}`).join("\n"));
  await expect(teacher.getByText(/Pasted 54 marks/)).toBeVisible();
  await saved(teacher);
  await paste(cell(teacher, 0, 2), Array.from({ length: 30 }, (_, i) => String(25 + i)).join("\r\n"));
  await expect(teacher.getByText(/Pasted 30 marks/)).toBeVisible();
  await saved(teacher);

  await teacher.context().setOffline(true);
  await cell(teacher, 0, 1).fill("17");
  await expect(teacher.getByText(/No connection. 1 mark is kept on this computer/)).toBeVisible();
  await teacher.context().setOffline(false);
  await saved(teacher);
  await teacher.reload();
  await expect(cell(teacher, 0, 1)).toHaveValue("17");
  await expect(cell(teacher, 29, 2)).toHaveValue("54");
});

test("handing in asks about each missing mark by name", async () => {
  const name = async (row: number) => (await teacher.locator(`tr[data-row="${row}"] th`).innerText()).split("\n")[0]!.trim();
  const [second, third] = [await name(1), await name(2)];
  await teacher.getByRole("button", { name: "Hand in", exact: true }).click();
  const dialog = teacher.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "2 marks are missing" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Hand in", exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: `${second} was absent for 2nd test` }).click();
  await dialog.getByLabel(new RegExp(`${third} 2nd test`)).fill("9");
  await dialog.getByRole("button", { name: "Hand in", exact: true }).click();
  await expect(teacher.getByText(/This subject has been handed in/)).toBeVisible();
  await expect(teacher.locator('tr[data-row="1"]')).toContainText("Abs");
});

test("the class teacher rates conduct and writes comments", async () => {
  await teacher.goto("/teach/results");
  await follow(teacher, teacher.getByRole("link", { name: "SS1 Gold", exact: true }), /results\/[^/]+$/);
  await follow(teacher, teacher.getByRole("link", { name: "Comments", exact: true }), /tab=comments/);
  await teacher.getByRole("button", { name: "Rate everything 4" }).click();
  await teacher.getByLabel("Your comment").fill("Works hard and helps others.");
  await expect(teacher.getByText("1 of 30 done")).toBeVisible();
  await teacher.getByRole("button", { name: "Next student", exact: true }).click();
  await teacher.getByRole("button", { name: "Works hard and helps others." }).click();
  await saved(teacher);
  await teacher.reload();
  await expect(teacher.getByText("1 of 30 done")).toBeVisible();
});

test("an administrator approves, publishes and corrects a mark", async () => {
  await admin.goto("/start");
  await follow(admin, admin.getByRole("link", { name: "Results", exact: true }).first(), /\/results$/);
  await follow(admin, admin.getByRole("link", { name: "SS1 Gold", exact: true }), /results\/[^/]+$/);
  await admin.getByRole("button", { name: "Approve", exact: true }).click();
  const approve = admin.getByRole("dialog");
  await expect(approve.getByText(/28 students have no comment/)).toBeVisible();
  await approve.getByLabel("The next term starts on").fill(new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10));
  await approve.getByRole("checkbox").check();
  await approve.getByRole("button", { name: "Approve", exact: true }).click();
  await admin.getByRole("button", { name: "Publish", exact: true }).click();
  await admin.getByRole("button", { name: "Publish 30 report cards" }).click();
  await expect(admin.getByText(/^Published$/)).toBeVisible();

  const row = admin.locator(".res-class tbody tr").last();
  const before = await row.innerText();
  await follow(admin, row.getByRole("link"), /correct\?student=/);
  await admin.getByLabel("Subject", { exact: true }).selectOption({ label: "Physics" });
  await admin.getByLabel("Exam, out of 60").fill("59");
  await admin.getByRole("button", { name: "See what this changes" }).click();
  await expect(admin.getByRole("heading", { name: "What this changes" })).toBeVisible();
  await expect(admin.getByText(/other cards? changes? too/)).toBeVisible();
  await admin.getByRole("button", { name: "Correct it" }).click();
  await expect(admin.getByText(/It is written on the report card/)).toBeVisible();
  await expect(admin.getByRole("heading", { name: "Corrected already" })).toBeVisible();
  await admin.goBack();
  await admin.reload();
  await expect(row).toContainText("Corrected");
  expect(await row.innerText()).not.toBe(before);
});

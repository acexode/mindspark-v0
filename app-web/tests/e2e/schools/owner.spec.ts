import { test } from "@playwright/test";
import { expect, logInAsOwner } from "./helpers";

/** The owner's account is made on the server with a password to change (scripts/owner.ts), as every account a school makes is. */
test("someone given a password chooses their own before anything else opens", async ({ page }) => {
  test.setTimeout(300_000);
  await logInAsOwner(page);
  await expect(page.getByRole("heading", { name: "Schools", level: 1 })).toBeVisible({ timeout: 60_000 });
});

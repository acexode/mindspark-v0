import { expect, test } from "@playwright/test";
import { logInAsOwner } from "./helpers";

/** The owner's account is made on the server with a password to change (scripts/owner.ts), as every account a school makes is. */
test("someone given a password chooses their own before anything else opens", async ({ page }) => {
  await logInAsOwner(page);
  await expect(page.getByRole("heading", { name: "Welcome, Mindspark Owner" })).toBeVisible();
});

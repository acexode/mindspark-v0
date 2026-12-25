import { expect, type Page } from "@playwright/test";

/** Opens a page that sits inside one of the sidebar's groups. On the slim rail, choosing the group opens the sidebar. */
export async function openFromGroup(page: Page, group: string, name: string): Promise<void> {
  const nav = page.getByLabel("Main");
  const toggle = nav.getByRole("button", { name: group });
  const link = nav.getByRole("link", { name, exact: true });
  // Again if the sidebar was still opening or closing when we looked.
  await expect(async () => {
    if (!(await link.isVisible())) await toggle.click({ timeout: 5_000 });
    await link.click({ timeout: 5_000 });
  }).toPass();
}

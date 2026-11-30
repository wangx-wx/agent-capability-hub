import { expect, test } from "@playwright/test";

test("a visitor opens Agent collaboration from the public home tabs without logging in", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Agent 协作", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Agent 协作", exact: true })).toBeVisible();
  await expect(page.getByLabel("密码", { exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: "Skills 广场", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Skills 广场", exact: true })).toBeVisible();
});

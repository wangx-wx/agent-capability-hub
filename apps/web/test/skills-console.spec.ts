import { expect, test } from "@playwright/test";

test("anonymous visitors can open the Skills plaza and enter the login workspace", async ({ page }) => {
  await page.goto("/#/skills");
  await expect(page.getByRole("heading", { name: "Skills 广场", exact: true })).toBeVisible();
  await expect(page.getByLabel("搜索 Skills")).toBeVisible();
  await expect(page.getByLabel("密码", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "登录工作台", exact: true }).click();
  await expect(page.getByLabel("账号")).toBeVisible();
});

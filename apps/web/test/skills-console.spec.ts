import { expect, test } from "@playwright/test";

test("anonymous visitors can open the Skills plaza and enter the login workspace", async ({ page }) => {
  await page.goto("/#/skills");
  await expect(page.getByRole("heading", { name: "Skills 广场", exact: true })).toBeVisible();
  await expect(page.getByLabel("搜索 Skills")).toBeVisible();
  await expect(page.getByLabel("密码", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "登录工作台", exact: true }).click();
  await expect(page.getByLabel("账号")).toBeVisible();
});

test("administrator registers a source and publishes a selected skill for anonymous browsing", async ({ page, browser }) => {
  await page.goto("/");
  await page.getByLabel("账号").fill("browser-admin");
  await page.getByLabel("密码", { exact: true }).fill("browser-test-password");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.getByRole("button", { name: "Skills 来源", exact: true }).click();
  await page.getByRole("button", { name: "登记来源", exact: true }).click();
  await page.getByLabel("GitHub 地址").fill("https://github.com/example/workflows");
  await page.getByRole("button", { name: "登记", exact: true }).click();
  await page.getByRole("button", { name: "解析来源", exact: true }).click();
  const skill = page.getByRole("article", { name: "browser-review", exact: true });
  await expect(skill).toBeVisible();
  await skill.getByRole("button", { name: "发布", exact: true }).click();
  await expect(skill.getByText("已发布", { exact: true })).toBeVisible();
  const visitor = await browser.newContext();
  try {
    const plaza = await visitor.newPage();
    await plaza.goto(new URL("/#/skills", page.url()).toString());
    await expect(plaza.getByRole("article", { name: "browser-review", exact: true })).toBeVisible();
    await expect(plaza.getByRole("article", { name: "special-workflow", exact: true })).toHaveCount(0);
  } finally { await visitor.close(); }
});

import { expect, test } from "@playwright/test";

test("anonymous visitors land on the Skills plaza at root and can open login", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Skills 广场", exact: true })).toBeVisible();
  await expect(page.getByLabel("搜索 Skills")).toBeVisible();
  await expect(page.getByLabel("密码", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.getByLabel("账号")).toBeVisible();
});

test("administrator registers a source and publishes a selected skill for anonymous browsing", async ({ page, browser }) => {
  await page.goto("/#/overview");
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
  const special = page.getByRole("article", { name: "special-workflow", exact: true });
  await special.getByLabel("special-workflow可见性").selectOption("restricted");
  await special.getByRole("button", { name: "发布", exact: true }).click();
  await page.getByRole("button", { name: "关闭", exact: true }).click();
  await page.getByRole("button", { name: "Skills 广场", exact: true }).click();
  await expect(page.getByRole("button", { name: "进入工作台", exact: true })).toBeVisible();
  await expect(page.getByRole("article", { name: "special-workflow", exact: true })).toBeVisible();
  const visitor = await browser.newContext();
  try {
    const plaza = await visitor.newPage();
    await plaza.goto(new URL("/#/skills", page.url()).toString());
    await expect(plaza.getByRole("article", { name: "browser-review", exact: true })).toBeVisible();
    await expect(plaza.getByRole("article", { name: "special-workflow", exact: true })).toHaveCount(0);
    await visitor.grantPermissions(["clipboard-read", "clipboard-write"]);
    const card = plaza.getByRole("article", { name: "browser-review", exact: true });
    await card.getByRole("button", { name: "复制安装命令", exact: true }).click();
    await expect.poll(() => plaza.evaluate(() => navigator.clipboard.readText())).toContain("example/workflows/skills/browser-review");
    await plaza.getByLabel("安装目标 Agent").selectOption("codex");
    await card.getByRole("button", { name: "复制安装命令", exact: true }).click();
    await expect.poll(() => plaza.evaluate(() => navigator.clipboard.readText())).toContain("-a 'codex'");
    await expect(card.getByText("安装跟随来源分支", { exact: true })).toBeVisible();
    await plaza.getByLabel("搜索 Skills").fill("not-a-skill");
    await expect(plaza.getByRole("article")).toHaveCount(0);
    await plaza.getByRole("button", { name: "清空搜索" }).click();
    await expect(card).toBeVisible();
    await plaza.setViewportSize({ width: 390, height: 844 });
    await expect(card).toBeVisible();
    expect(await plaza.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await plaza.screenshot({ path: "../../dev-artifacts/agent-workspace-20261129/plaza-mobile.png", fullPage: true });
  } finally { await visitor.close(); }
});

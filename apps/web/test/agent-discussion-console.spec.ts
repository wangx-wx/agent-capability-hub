import { expect, test } from "@playwright/test";

test("administrator runs a multi-agent @mention task and switches between timeline and native transcript", async ({ page }) => {
  await page.goto("/#/overview");
  await page.getByLabel("账号").fill("browser-admin");
  await page.getByLabel("密码", { exact: true }).fill("browser-test-password");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.getByRole("button", { name: "Skills 广场", exact: true }).click();
  await page.getByRole("tab", { name: "Agent 协作", exact: true }).click();

  await page.getByRole("button", { name: "添加项目", exact: true }).click();
  await page.getByLabel("项目名称").fill("Local project");
  const workspace = await page.request.get("http://127.0.0.1:3310/__fixture__/workspace");
  await page.getByLabel("项目目录").fill((await workspace.json()).legacyPath);
  await page.getByRole("button", { name: "保存项目", exact: true }).click();

  await page.getByRole("button", { name: "新建任务", exact: true }).click();
  await page.getByLabel("任务名称").fill("Refund architecture");
  await expect(page.getByLabel("任务目标")).toHaveCount(0);
  await page.getByLabel("选择 Claude Code").check();
  await page.getByLabel("选择 Antigravity CLI").check();
  await page.getByRole("button", { name: "创建任务", exact: true }).click();

  await page.getByLabel("补充要求").fill("设计退款架构，增加 REQUIRE-901");
  await page.getByRole("button", { name: "发送", exact: true }).click();
  await expect(page.getByRole("status", { name: "任务状态" })).toContainText("等待你的指令");

  const timeline = page.getByRole("region", { name: "协作主线", exact: true });
  await expect(timeline).toContainText("异步回调需要幂等处理");

  await page.getByRole("button", { name: "展开任务详情", exact: true }).click();
  const inspector = page.getByRole("complementary", { name: "任务详情面板", exact: true });
  await expect(inspector).toContainText("群聊自由接力");
  await page.getByRole("button", { name: "关闭任务详情", exact: true }).click();
  await expect(inspector).toHaveCount(0);
  await page.getByRole("button", { name: "展开任务详情", exact: true }).click();
  await expect(inspector).toContainText("群聊自由接力");
  await page.getByRole("button", { name: "关闭任务详情", exact: true }).click();

  const leftSidebar = page.getByRole("complementary", { name: "项目与任务栏", exact: true });
  await expect(leftSidebar).toContainText("Local project");
  await page.getByRole("button", { name: "收起项目栏", exact: true }).click();
  await expect(leftSidebar).not.toContainText("Local project");
  await page.getByRole("button", { name: "展开项目栏", exact: true }).click();
  await expect(leftSidebar).toContainText("Local project");

  await page.reload();
  await expect(page.getByRole("region", { name: "协作主线", exact: true })).toContainText("异步回调需要幂等处理");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

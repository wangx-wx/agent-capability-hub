import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const ARTIFACT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../dev-artifacts/ui-smoothness-20261229",
);

test("frosted inset shell, page transitions, and bidirectional overlays work smoothly across themes", async ({
  page,
}) => {
  mkdirSync(ARTIFACT_DIR, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto("/#/overview");
  await page.getByLabel("账号").fill("browser-admin");
  await page.getByLabel("密码", { exact: true }).fill("browser-test-password");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.getByRole("navigation", { name: "主导航" })).toBeVisible();

  // 1. Inset workspace canvas + page-in container
  await expect(page.locator(".ach-workspace-canvas")).toBeVisible();
  await expect(page.locator("main > .ach-page-in")).toBeVisible();
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "overview-light.png"), fullPage: true });

  // 2. Smooth sidebar collapse and expand without horizontal overflow
  const sidebar = page.locator("aside");
  await expect(sidebar).toHaveCSS("width", "232px");
  await page.getByRole("button", { name: "收起侧栏", exact: true }).click();
  await expect(sidebar).toHaveCSS("width", "72px");
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "overview-collapsed.png") });
  await page.getByRole("button", { name: "展开侧栏", exact: true }).click();
  await expect(sidebar).toHaveCSS("width", "232px");

  // 3. Dropdown popover animation class & clean dismissal
  await page.getByRole("button", { name: "切换主题", exact: true }).click();
  const themeMenu = page.locator(".ach-popover[data-state='open']");
  await expect(themeMenu).toBeVisible();
  await page.getByRole("menuitem", { name: "深色模式", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".ach-popover")).toHaveCount(0);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "overview-dark.png"), fullPage: true });

  // 4. Modal open & bidirectional close animation
  await page.getByRole("button", { name: "账号菜单", exact: true }).click();
  await page.getByRole("menuitem", { name: "修改密码", exact: true }).click();
  const passwordModal = page.locator(".ach-modal[data-state='open']");
  await expect(passwordModal).toBeVisible();
  await passwordModal.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(page.locator(".ach-modal")).toHaveCount(0);

  // 5. Navigate to MCP Services & verify smooth page-in + services view
  await page.getByRole("button", { name: "MCP 服务", exact: true }).click();
  await expect(page.locator("main > .ach-page-in")).toBeVisible();
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "services-dark.png"), fullPage: true });

  // Restore light theme and verify zero horizontal overflow
  await page.getByRole("button", { name: "切换主题", exact: true }).click();
  await page.getByRole("menuitem", { name: "浅色模式", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

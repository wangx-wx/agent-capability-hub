import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const ARTIFACT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../dev-artifacts/ui-layout-refresh-20261128",
);

test("refreshed roles top-bar + tabs, skill sources drawer, and skills plaza render cleanly", async ({
  page,
}) => {
  mkdirSync(ARTIFACT_DIR, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Skills 广场", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "登录", exact: true })).toBeVisible();
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "skills-plaza-home-anon.png"), fullPage: true });
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.getByLabel("账号").fill("browser-admin");
  await page.getByLabel("密码", { exact: true }).fill("browser-test-password");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.getByRole("navigation", { name: "主导航" })).toBeVisible();

  // 1. Register or open existing Skill source via full-width card + right Drawer
  await page.getByRole("button", { name: "Skills 来源", exact: true }).click();
  await expect(page.getByText(/显示 \d+ \/ \d+ 个来源|尚未登记任何 Skills 来源/)).toBeVisible();
  const existingSource = page.getByRole("button", { name: /example\/workflows/ }).first();
  if (await existingSource.isVisible().catch(() => false)) {
    await existingSource.click();
  } else {
    await page.getByRole("button", { name: "登记来源", exact: true }).click();
    await page.getByLabel("GitHub 地址").fill("https://github.com/example/workflows");
    await page.getByRole("button", { name: "登记", exact: true }).click();
  }

  const sourceDrawer = page.getByRole("dialog", { name: "example/workflows" });
  await expect(sourceDrawer).toBeVisible();
  const parseBtn = sourceDrawer.getByRole("button", { name: "解析来源", exact: true });
  if (await parseBtn.isVisible().catch(() => false)) {
    await parseBtn.click();
  }

  const reviewSkill = sourceDrawer.getByRole("article", { name: "browser-review", exact: true });
  await expect(reviewSkill).toBeVisible();
  const publishReview = reviewSkill.getByRole("button", { name: "发布", exact: true });
  if (await publishReview.isVisible().catch(() => false)) {
    await publishReview.click();
  }
  await expect(reviewSkill.getByText("已发布", { exact: true })).toBeVisible();

  const specialSkill = sourceDrawer.getByRole("article", { name: "special-workflow", exact: true });
  await specialSkill.getByLabel("special-workflow可见性").selectOption("restricted");
  const publishSpecial = specialSkill.getByRole("button", { name: "发布", exact: true });
  if (await publishSpecial.isVisible().catch(() => false)) {
    await publishSpecial.click();
  }

  await page.screenshot({ path: path.join(ARTIFACT_DIR, "skill-sources-drawer.png") });
  await sourceDrawer.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(sourceDrawer).toHaveCount(0);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "skill-sources-grid.png"), fullPage: true });

  // 2. RolesPage top horizontal role bar + tabbed MCP / Agent Skills grants
  await page.getByRole("button", { name: "角色与授权", exact: true }).click();
  await page.getByRole("button", { name: "新建角色", exact: true }).click();
  await page.getByLabel("角色名称", { exact: true }).fill("Layout Reviewer");
  await page.getByRole("dialog", { name: "新建角色" }).getByRole("button", { name: "创建角色", exact: true }).click();

  await expect(page.getByRole("button", { name: /Layout Reviewer/ })).toBeVisible();
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "roles-mcp-tab.png"), fullPage: true });

  const tabGroup = page.getByRole("group", { name: "授权资源分类" });
  await tabGroup.getByRole("button", { name: /Agent Skills/ }).click();
  await expect(page.getByText("受限技能（需显式授予角色）")).toBeVisible();
  await page.getByRole("checkbox", { name: /special-workflow/ }).first().check();
  await page.getByRole("button", { name: "保存授权", exact: true }).click();
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "roles-skills-tab.png"), fullPage: true });

  // 3. Skills Plaza modern card grid + direct copy without expanding command block
  await page.getByRole("button", { name: "Skills 广场", exact: true }).click();
  await expect(page.getByRole("button", { name: "进入工作台", exact: true })).toBeVisible();
  const agentOptions = await page.getByLabel("安装目标 Agent").locator("option").allTextContents();
  expect(agentOptions).toEqual([
    "本地 CLI 自动选择",
    "antigravity",
    "antigravity-cli",
    "openclaw",
    "cline",
    "codex",
    "codebuddy",
    "claude-code",
    "gemini-cli",
    "opencode",
    "pi",
    "grok",
    "hermes-agent",
    "qoder",
  ]);
  const card = page.getByRole("article", { name: "browser-review", exact: true });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "复制安装命令", exact: true }).click();
  await expect(card.locator("pre")).toHaveCount(0);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "skills-plaza-desktop.png"), fullPage: true });

  // 4. Switch to Dark Mode via ThemeToggle on Skills Plaza and verify workspace dark theme
  await page.getByRole("button", { name: "切换主题", exact: true }).click();
  await page.getByRole("menuitem", { name: "深色模式", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "skills-plaza-dark.png"), fullPage: true });

  await page.getByRole("button", { name: "进入工作台", exact: true }).click();
  await page.getByRole("button", { name: "角色与授权", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.screenshot({ path: path.join(ARTIFACT_DIR, "roles-dark.png"), fullPage: true });

  // Restore to system theme
  await page.getByRole("button", { name: "切换主题", exact: true }).click();
  await page.getByRole("menuitem", { name: "跟随系统", exact: true }).click();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

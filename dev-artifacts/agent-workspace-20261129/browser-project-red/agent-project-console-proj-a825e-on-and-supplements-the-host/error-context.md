# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: agent-project-console.spec.ts >> projects own their tasks and a visitor reads one agent's native conversation and supplements the host
- Location: test/agent-project-console.spec.ts:12:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: '添加项目', exact: true })

```

# Page snapshot

```yaml
- generic [ref=e2]:
  - region "Notifications alt+T"
  - banner [ref=e3]:
    - generic [ref=e4]:
      - link "Agent Hub" [ref=e5] [cursor=pointer]:
        - /url: "#/skills"
      - tablist "首页板块" [ref=e18]:
        - tab "Skills 广场" [ref=e19] [cursor=pointer]
        - tab "Agent 协作" [selected] [ref=e23] [cursor=pointer]
      - generic [ref=e27]:
        - button "切换主题" [ref=e28] [cursor=pointer]
        - button "登录" [ref=e31] [cursor=pointer]
  - generic [ref=e35]:
    - generic [ref=e36]:
      - heading "Agent 协作" [level=1] [ref=e37]
      - paragraph [ref=e38]: 由主持人组织成员讨论、分工实施，并查看上下文和执行过程。
    - generic [ref=e39]:
      - button "登记工作区" [ref=e40] [cursor=pointer]
      - button "新建任务" [disabled] [ref=e43]
  - generic [ref=e45]:
    - complementary "讨论列表" [ref=e46]:
      - heading "任务记录 0" [level=2] [ref=e47]
      - paragraph [ref=e48]: 先登记工作区，再创建任务。
    - main [ref=e49]:
      - generic [ref=e50]: 选择或创建任务，由主持人安排成员工作。
```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | 
  3  | test("a visitor opens Agent collaboration from the public home tabs without logging in", async ({ page }) => {
  4  |   await page.goto("/");
  5  |   await page.getByRole("tab", { name: "Agent 协作", exact: true }).click();
  6  |   await expect(page.getByRole("heading", { name: "Agent 协作", exact: true })).toBeVisible();
  7  |   await expect(page.getByLabel("密码", { exact: true })).toHaveCount(0);
  8  |   await page.getByRole("tab", { name: "Skills 广场", exact: true }).click();
  9  |   await expect(page.getByRole("heading", { name: "Skills 广场", exact: true })).toBeVisible();
  10 | });
  11 | 
  12 | test("projects own their tasks and a visitor reads one agent's native conversation and supplements the host", async ({ page }) => {
  13 |   await page.goto("/#/agent-discussions");
> 14 |   await page.getByRole("button", { name: "添加项目", exact: true }).click();
     |                                                                 ^ Error: locator.click: Test timeout of 30000ms exceeded.
  15 |   await page.getByLabel("项目名称").fill("Project Alpha");
  16 |   await page.getByRole("button", { name: "选择文件夹", exact: true }).click();
  17 |   const workspace = await page.request.get("http://127.0.0.1:3310/__fixture__/workspace");
  18 |   const directories = await workspace.json();
  19 |   await expect(page.getByLabel("项目目录")).toHaveValue(directories.path);
  20 |   await page.getByRole("button", { name: "保存项目", exact: true }).click();
  21 |   await page.getByRole("button", { name: "为 Project Alpha 新建任务" }).click();
  22 |   await page.getByLabel("任务名称").fill("Refund architecture");
  23 |   await page.getByLabel("任务目标").fill("设计退款状态机");
  24 |   await page.getByLabel("选择 Claude Code").check();
  25 |   await page.getByRole("button", { name: "创建任务", exact: true }).click();
  26 |   await expect(page.getByRole("region", { name: "项目 Project Alpha", exact: true })).toContainText("Refund architecture");
  27 |   await page.getByLabel("补充要求").fill("增加 REQUIRE-901");
  28 |   await page.getByRole("button", { name: "发送补充", exact: true }).click();
  29 |   await page.getByRole("button", { name: "开始任务", exact: true }).click();
  30 |   await expect(page.getByRole("status", { name: "任务状态" })).toContainText("任务已完成");
  31 |   await expect(page.getByLabel("最终方案")).toContainText("REQUIRE-901 已纳入");
  32 |   await page.getByRole("tab", { name: "Claude Code", exact: true }).click();
  33 |   const transcript = page.getByRole("region", { name: "Agent 会话记录", exact: true });
  34 |   await expect(transcript).toContainText("后端需要检查幂等约束");
  35 |   await expect(transcript).toContainText("我正在检查后端接口。");
  36 |   await expect(transcript).toContainText("原生文件中的仓库说明");
  37 |   await expect(transcript).toContainText("原生会话记录");
  38 |   await page.reload();
  39 |   await expect(page.getByRole("tab", { name: "Claude Code", exact: true })).toHaveAttribute("aria-selected", "true");
  40 |   await expect(transcript).toContainText("原生文件中的仓库说明");
  41 |   await page.screenshot({ path: "../../dev-artifacts/agent-workspace-20261129/projects-desktop.png", fullPage: true });
  42 |   await page.getByRole("button", { name: "添加项目", exact: true }).click();
  43 |   await page.getByLabel("项目名称").fill("Project Beta");
  44 |   await page.getByLabel("项目目录").fill(directories.secondaryPath);
  45 |   await page.getByRole("button", { name: "保存项目", exact: true }).click();
  46 |   await expect(page.getByRole("region", { name: "项目 Project Beta", exact: true })).not.toContainText("Refund architecture");
  47 |   await page.getByRole("button", { name: "任务 Refund architecture", exact: true }).click();
  48 |   await expect(page.getByRole("heading", { name: "Refund architecture", exact: true })).toBeVisible();
  49 |   await page.setViewportSize({ width: 390, height: 844 });
  50 |   expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  51 |   await page.screenshot({ path: "../../dev-artifacts/agent-workspace-20261129/projects-mobile.png", fullPage: true });
  52 | });
  53 | 
```
# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: agent-project-console.spec.ts >> projects own their tasks and a visitor reads one agent's native conversation and supplements the host
- Location: test/agent-project-console.spec.ts:12:1

# Error details

```
Error: locator.click: Error: strict mode violation: getByRole('button', { name: '任务 Refund architecture', exact: true }) resolved to 2 elements:
    1) <button aria-label="任务 Refund architecture" class="w-full text-left rounded-lg p-2 text-[12px] cursor-pointer text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]">…</button> aka getByRole('region', { name: '项目 Local project' }).getByRole('button', { name: '任务 Refund architecture' })
    2) <button aria-label="任务 Refund architecture" class="w-full text-left rounded-lg p-2 text-[12px] cursor-pointer text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]">…</button> aka getByRole('region', { name: '项目 Project Alpha' }).getByRole('button', { name: '任务 Refund architecture' })

Call log:
  - waiting for getByRole('button', { name: '任务 Refund architecture', exact: true })

```

# Page snapshot

```yaml
- generic [ref=f1e2]:
  - region "Notifications alt+T"
  - generic [ref=f1e3]:
    - banner [ref=f1e4]:
      - generic [ref=f1e5]:
        - link "Agent Hub" [ref=f1e6] [cursor=pointer]:
          - /url: "#/skills"
        - tablist "首页板块" [ref=f1e19]:
          - tab "Skills 广场" [ref=f1e20] [cursor=pointer]
          - tab "Agent 协作" [selected] [ref=f1e24] [cursor=pointer]
        - generic [ref=f1e28]:
          - button "切换主题" [ref=f1e29] [cursor=pointer]
          - button "登录" [ref=f1e32] [cursor=pointer]
    - generic [ref=f1e36]:
      - complementary [ref=f1e37]:
        - generic [ref=f1e38]:
          - generic [ref=f1e39]:
            - heading "项目" [level=2] [ref=f1e40]
            - button "添加项目" [ref=f1e41] [cursor=pointer]
          - navigation "项目列表" [ref=f1e43]:
            - region "项目 Local project" [ref=f1e44]:
              - generic [ref=f1e45]:
                - button "Local project" [ref=f1e46] [cursor=pointer]
                - button "为 Local project 新建任务" [ref=f1e50] [cursor=pointer]
              - button "任务 Refund architecture" [ref=f1e53] [cursor=pointer]:
                - generic [ref=f1e54]: Refund architecture
                - generic [ref=f1e55]: 任务已完成
            - region "项目 Project Alpha" [ref=f1e56]:
              - generic [ref=f1e57]:
                - button "Project Alpha" [ref=f1e58] [cursor=pointer]
                - button "为 Project Alpha 新建任务" [ref=f1e62] [cursor=pointer]
              - button "任务 Refund architecture" [ref=f1e65] [cursor=pointer]:
                - generic [ref=f1e66]: Refund architecture
                - generic [ref=f1e67]: 任务已完成
            - region "项目 Project Beta" [ref=f1e68]:
              - generic [ref=f1e69]:
                - button "Project Beta" [ref=f1e70] [cursor=pointer]
                - button "为 Project Beta 新建任务" [ref=f1e74] [cursor=pointer]
              - paragraph [ref=f1e77]: 尚无任务
      - main [ref=f1e78]:
        - generic [ref=f1e79]:
          - generic [ref=f1e80]:
            - heading "Agent 协作" [level=1] [ref=f1e81]
            - generic [ref=f1e82]: Project Beta
          - button "新建任务" [ref=f1e86] [cursor=pointer]
        - generic [ref=f1e89]:
          - heading "给 Agent 小组一个任务" [level=2] [ref=f1e92]
          - paragraph [ref=f1e93]: 选择已有任务，或创建新任务，由主持人组织成员分析与实施。
          - button "创建新任务" [ref=f1e94] [cursor=pointer]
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
  14 |   await page.getByRole("button", { name: "添加项目", exact: true }).click();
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
> 47 |   await page.getByRole("button", { name: "任务 Refund architecture", exact: true }).click();
     |                                                                                   ^ Error: locator.click: Error: strict mode violation: getByRole('button', { name: '任务 Refund architecture', exact: true }) resolved to 2 elements:
  48 |   await expect(page.getByRole("heading", { name: "Refund architecture", exact: true })).toBeVisible();
  49 |   await page.setViewportSize({ width: 390, height: 844 });
  50 |   expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  51 |   await page.screenshot({ path: "../../dev-artifacts/agent-workspace-20261129/projects-mobile.png", fullPage: true });
  52 | });
  53 | 
```
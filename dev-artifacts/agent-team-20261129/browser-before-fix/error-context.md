# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: agent-discussion-console.spec.ts >> administrator selects a host and inspects a delegated task's context and tool execution
- Location: test/agent-discussion-console.spec.ts:3:1

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: getByLabel('运行详情')
Expected substring: "核对接口和文件"
Error: strict mode violation: getByLabel('运行详情') resolved to 2 elements:
    1) <div role="dialog" tabindex="-1" id="radix-_r_15_" data-state="open" aria-labelledby="radix-_r_16_" aria-describedby="_r_14_ radix-_r_17_" class="pointer-events-auto relative flex flex-col w-full max-h-[calc(100vh-32px)] rounded-[var(--radius-lg)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-lg)] ach-modal-in overflow-hidden max-w-[640px]">…</div> aka getByRole('dialog', { name: '运行详情' })
    2) <section aria-label="运行详情" class="space-y-4 min-w-0 text-[13px]">…</section> aka getByRole('region', { name: '运行详情' })

Call log:
  - Expect "toContainText" getByLabel('运行详情') with timeout 5000ms
  - waiting for getByLabel('运行详情')

```

# Page snapshot

```yaml
- generic:
  - generic:
    - region "Notifications alt+T"
    - generic [aria-hidden]:
      - complementary:
        - generic:
          - generic:
            - generic:
              - generic: Agent Hub
              - generic: 能力中台
          - navigation:
            - generic:
              - generic: 工作区
              - generic:
                - button:
                  - generic: 概览
                - button:
                  - generic: Agent 协作
            - generic:
              - generic: 能力接入
              - generic:
                - button:
                  - generic: MCP 服务
                - button:
                  - generic: Skills 来源
                - button:
                  - generic: 调用审计
                - button:
                  - generic: Skills 广场
            - generic:
              - generic: 访问控制
              - generic:
                - button:
                  - generic: 用户
                - button:
                  - generic: 角色与授权
                - button:
                  - generic: API Keys
          - generic:
            - generic: SQLite 实例 · 正常
            - button [expanded]
      - generic:
        - banner:
          - generic:
            - navigation:
              - generic:
                - button: 控制台
              - generic:
                - generic: /
                - generic: Agent 协作
          - generic:
            - generic: 管理员
            - button
            - button:
              - generic: browser-admin
        - main:
          - generic:
            - generic:
              - generic:
                - heading [level=1]: Agent 协作
                - paragraph: 由主持人组织成员讨论、分工实施，并查看上下文和执行过程。
              - generic:
                - button: 登记工作区
                - button: 新建任务
            - generic:
              - complementary:
                - heading [level=2]: 讨论记录 1
                - generic:
                  - button:
                    - generic: Refund architecture
                    - generic: 任务已完成
              - main:
                - generic:
                  - generic:
                    - generic:
                      - heading [level=2]: Refund architecture
                      - paragraph: Local project · /Users/wangx/workspace/aaa/github/agent-capability-hub/apps/api
                    - status:
                      - generic: 任务已完成
                  - paragraph: 设计退款架构
                  - generic: 主持人 Codex · 第 1 轮 · 讨论与方案 · 实时同步
                - region:
                  - generic:
                    - generic:
                      - text: Codex
                      - generic: 主持人
                    - paragraph: 整体分析与协调
                    - paragraph: 已停止
                  - generic:
                    - generic: Pi
                    - paragraph: 快速分析与评审
                    - paragraph: 已停止
                  - generic:
                    - generic: Claude Code
                    - paragraph: 后端实现
                    - paragraph: 已停止
                  - generic:
                    - generic: Antigravity CLI
                    - paragraph: 前端实现
                    - paragraph: 已停止
                - region:
                  - heading [level=2]: 分工记录
                  - generic:
                    - paragraph: 第 1 轮 · Claude Code · 评审与分析
                    - paragraph: 检查异步回调和幂等约束
                    - text: 等待执行
                - region:
                  - heading [level=2]: 执行链路
                  - generic:
                    - generic: "#1 · Codex · 主持 · 任务已完成"
                    - button: 上下文与工具
                  - generic:
                    - generic: "#2 · Claude Code · 成员 · 任务已完成"
                    - button: 上下文与工具
                  - generic:
                    - generic: "#3 · Codex · 主持 · 任务已完成"
                    - button: 上下文与工具
                - region:
                  - heading [level=2]: 共享讨论区
                  - generic:
                    - article:
                      - generic:
                        - strong: 你
                        - generic: 发给 Codex · 已回应
                      - generic: 增加 REQUIRE-901
                    - article:
                      - generic:
                        - strong: Codex
                        - generic: 主持人决策
                      - generic: 先检查退款状态机，再根据评审修订。
                      - group:
                        - generic: 本轮参考 1 条发言
                    - article:
                      - generic:
                        - strong: Claude Code
                        - generic: 成员反馈
                      - generic: 异步回调需要幂等处理，状态机方案可行。
                      - group:
                        - generic: 本轮参考 2 条发言
                    - article:
                      - generic:
                        - strong: Codex
                        - generic: 主持人决策
                      - generic: 已根据 Claude 的异步回调审查完成状态机方案。 用户补充 REQUIRE-901 已纳入。
                      - group:
                        - generic: 本轮参考 3 条发言
                - region:
                  - heading [level=2]: 共识与分歧
                  - generic:
                    - generic:
                      - heading [level=3]: 共识
                      - paragraph: 汇总者尚未列出单独的共识，请结合完整方案核对。
                    - generic:
                      - heading [level=3]: 分歧与待决定事项
                      - paragraph: 尚未形成单独的未决事项记录。讨论结束后请审阅方案中的假设和风险。
                - region:
                  - generic:
                    - heading [level=2]: 最终方案
                    - generic:
                      - button:
                        - generic: 复制方案
                      - button: 下载 Markdown
                  - generic: 已根据 Claude 的异步回调审查完成状态机方案。 用户补充 REQUIRE-901 已纳入。
  - dialog "运行详情" [ref=e2]:
    - generic [ref=e3]:
      - generic [ref=e4]:
        - heading "运行详情" [level=2] [ref=e5]
        - paragraph [ref=e6]: Claude Code · 任务已完成
      - button "关闭" [active] [ref=e8] [cursor=pointer]
    - region "运行详情" [ref=e13]:
      - generic [ref=e14]:
        - generic [ref=e15]: 执行成员 · 只读
        - button "关闭运行详情" [ref=e16] [cursor=pointer]
      - group [ref=e17]:
        - generic "实际发送的上下文" [ref=e18] [cursor=pointer]
      - generic [ref=e19]:
        - strong [ref=e20]: 公开分析说明
        - paragraph [ref=e21]: 核对接口和文件
      - generic [ref=e22]:
        - heading "工具调用" [level=3] [ref=e23]
        - group [ref=e24]:
          - generic "Read · read-1" [ref=e25] [cursor=pointer]
```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | 
  3  | test("administrator selects a host and inspects a delegated task's context and tool execution", async ({ page }) => {
  4  |   await page.goto("/#/overview");
  5  |   await page.getByLabel("账号").fill("browser-admin");
  6  |   await page.getByLabel("密码", { exact: true }).fill("browser-test-password");
  7  |   await page.getByRole("button", { name: "登录", exact: true }).click();
  8  |   await page.getByRole("button", { name: "Agent 协作", exact: true }).click();
  9  |   await page.getByRole("button", { name: "登记工作区", exact: true }).click();
  10 |   await page.getByLabel("工作区名称").fill("Local project");
  11 |   const workspace = await page.request.get("http://127.0.0.1:3310/__fixture__/workspace");
  12 |   await page.getByLabel("本机目录").fill((await workspace.json()).path);
  13 |   await page.getByRole("button", { name: "保存工作区", exact: true }).click();
  14 |   await page.getByRole("button", { name: "新建任务", exact: true }).click();
  15 |   await page.getByLabel("任务名称").fill("Refund architecture");
  16 |   await page.getByLabel("任务目标").fill("设计退款架构");
  17 |   await page.getByLabel("选择 Claude Code").check();
  18 |   await page.getByLabel("选择 Antigravity CLI").check();
  19 |   await page.getByRole("button", { name: "创建任务", exact: true }).click();
  20 |   await page.getByLabel("补充要求").fill("增加 REQUIRE-901");
  21 |   await page.getByRole("button", { name: "发送补充", exact: true }).click();
  22 |   await page.getByRole("button", { name: "开始任务", exact: true }).click();
  23 |   await expect(page.getByRole("status", { name: "任务状态" })).toContainText("任务已完成");
  24 |   await expect(page.getByLabel("最终方案")).toContainText("用户补充 REQUIRE-901 已纳入");
  25 |   await expect(page.getByLabel("分工记录")).toContainText("检查异步回调和幂等约束");
  26 |   await page.getByRole("button", { name: "查看 Claude Code 运行" }).click();
> 27 |   await expect(page.getByLabel("运行详情")).toContainText("核对接口和文件");
     |                                         ^ Error: expect(locator).toContainText(expected) failed
  28 |   await page.getByText("实际发送的上下文", { exact: true }).click();
  29 |   await expect(page.getByLabel("运行详情")).toContainText("先检查退款状态机");
  30 |   await page.getByText("Read · read-1", { exact: true }).click();
  31 |   await expect(page.getByLabel("运行详情")).toContainText("仓库说明");
  32 |   await page.getByRole("button", { name: "关闭运行详情" }).click();
  33 |   await page.reload();
  34 |   await expect(page.getByLabel("最终方案")).toContainText("异步回调审查");
  35 |   await page.screenshot({ path: "../../dev-artifacts/agent-team-20261129/team-desktop.png", fullPage: true });
  36 |   await page.setViewportSize({ width: 390, height: 844 });
  37 |   expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  38 |   await page.screenshot({ path: "../../dev-artifacts/agent-team-20261129/team-mobile.png", fullPage: true });
  39 | });
  40 | 
```
# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: agent-discussion-console.spec.ts >> administrator launches four agents and reads their automatic discussion and final plan
- Location: test/agent-discussion-console.spec.ts:3:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: 'Agent 协作', exact: true })

```

# Page snapshot

```yaml
- generic [ref=e2]:
  - region "Notifications alt+T"
  - generic [ref=e3]:
    - complementary [ref=e4]:
      - generic [ref=e5]:
        - generic [ref=e18]:
          - generic [ref=e19]: Agent Hub
          - generic [ref=e20]: 能力中台
        - navigation "主导航" [ref=e21]:
          - generic [ref=e22]:
            - generic [ref=e23]: 工作区
            - button "概览" [ref=e25] [cursor=pointer]
          - generic [ref=e32]:
            - generic [ref=e33]: 能力接入
            - generic [ref=e34]:
              - button "MCP 服务" [ref=e35] [cursor=pointer]
              - button "Skills 来源" [ref=e40] [cursor=pointer]
              - button "调用审计" [ref=e46] [cursor=pointer]
              - button "Skills 广场" [ref=e51] [cursor=pointer]
          - generic [ref=e56]:
            - generic [ref=e57]: 访问控制
            - generic [ref=e58]:
              - button "用户" [ref=e59] [cursor=pointer]
              - button "角色与授权" [ref=e66] [cursor=pointer]
              - button "API Keys" [ref=e70] [cursor=pointer]
        - generic [ref=e75]:
          - generic [ref=e76]: SQLite 实例 · 正常
          - button "收起侧栏" [expanded] [ref=e79] [cursor=pointer]
    - generic [ref=e83]:
      - banner [ref=e84]:
        - navigation "面包屑" [ref=e86]:
          - button "控制台" [ref=e88] [cursor=pointer]
          - generic [ref=e89]:
            - generic [ref=e90]: /
            - generic [ref=e91]: 概览
        - generic [ref=e92]:
          - generic [ref=e93]: 管理员
          - button "切换主题" [ref=e94] [cursor=pointer]
          - button "账号菜单" [ref=e97] [cursor=pointer]:
            - generic [ref=e101]: browser-admin
      - main [ref=e104]:
        - generic [ref=e106]:
          - generic [ref=e107]:
            - generic [ref=e108]:
              - heading "欢迎，browser-admin" [level=1] [ref=e109]
              - paragraph [ref=e110]: 查看本地实例运行状态、个人正式调用统计与平台规模，并快速进入服务、授权与审计管理。
            - button "刷新状态" [ref=e112] [cursor=pointer]
          - generic [ref=e119]:
            - generic [ref=e120]:
              - generic [ref=e126]:
                - generic [ref=e127]: MCP 服务
                - generic [ref=e128]: 0 / 0 已启用
              - button "管理" [ref=e129] [cursor=pointer]
            - generic [ref=e133]:
              - generic [ref=e141]:
                - generic [ref=e142]: 平台用户
                - generic [ref=e143]: 1 / 1 启用
              - button "管理" [ref=e144] [cursor=pointer]
            - generic [ref=e148]:
              - generic [ref=e153]:
                - generic [ref=e154]: 自定义角色
                - generic [ref=e155]: 0 个角色
              - button "授权" [ref=e156] [cursor=pointer]
          - generic [ref=e160]:
            - generic [ref=e161]:
              - heading "实例运行状态" [level=2] [ref=e162]
              - generic [ref=e163]:
                - generic [ref=e164]:
                  - generic [ref=e165]:
                    - strong [ref=e166]: API 服务
                    - text: Express · 本地服务进程
                  - generic [ref=e167]: 运行正常
                - generic [ref=e169]:
                  - generic [ref=e170]:
                    - strong [ref=e171]: 数据库
                    - text: SQLite · 单实例持久化
                  - generic [ref=e172]: 已连接
                - generic [ref=e174]:
                  - generic [ref=e175]:
                    - strong [ref=e176]: 有效 API Keys
                    - text: 未吊销且未过期的当前可用凭证
                  - generic [ref=e177]:
                    - generic [ref=e178]: "0"
                    - button "管理 Keys" [ref=e179] [cursor=pointer]
            - generic [ref=e180]:
              - generic [ref=e181]:
                - heading "我的调用统计" [level=2] [ref=e182]
                - paragraph [ref=e183]: 累计包含你全部 API Key 的正式调用。进行中与结果未知仅计入总次数，管理员试调用不计入。
              - generic [ref=e184]:
                - generic [ref=e185]:
                  - generic [ref=e186]: 总次数
                  - strong [ref=e187]: "0"
                - generic [ref=e188]:
                  - generic [ref=e189]: 成功数
                  - strong [ref=e190]: "0"
                - generic [ref=e191]:
                  - generic [ref=e192]: 失败数
                  - strong [ref=e193]: "0"
          - generic [ref=e194]:
            - generic [ref=e195]:
              - generic [ref=e196]:
                - heading "MCP 客户端接入" [level=2] [ref=e197]
                - paragraph [ref=e198]: 使用你的 API Key 作为 Bearer 凭证连接网关；工具列表按角色授权过滤，服务目录授权不会自动开放子工具。
              - group "选择客户端接入示例" [ref=e199]:
                - button "Claude Code" [pressed] [ref=e200] [cursor=pointer]
                - button "Codex" [ref=e202] [cursor=pointer]
                - button "通用 HTTP" [ref=e204] [cursor=pointer]
            - generic [ref=e206]:
              - code [ref=e210]: http://127.0.0.1:5310/mcp
              - button "复制 MCP 地址" [ref=e211] [cursor=pointer]:
                - generic [ref=e215]: 复制地址
            - generic [ref=e216]:
              - generic [ref=e217]: "# CLI 快速添加（local 范围） claude mcp add --transport http --scope local agent-hub http://127.0.0.1:5310/mcp \\ --header \"Authorization: Bearer <platform-api-key>\" # 或写入项目 .mcp.json（通过环境变量引用密钥） { \"mcpServers\": { \"agent-hub\": { \"type\": \"http\", \"url\": \"http://127.0.0.1:5310/mcp\", \"headers\": { \"Authorization\": \"Bearer ${ACH_API_KEY}\" } } } }"
              - button "复制配置片段" [ref=e219] [cursor=pointer]
```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | 
  3  | test("administrator launches four agents and reads their automatic discussion and final plan", async ({ page }) => {
  4  |   await page.goto("/#/overview");
  5  |   await page.getByLabel("账号").fill("browser-admin");
  6  |   await page.getByLabel("密码", { exact: true }).fill("browser-test-password");
  7  |   await page.getByRole("button", { name: "登录", exact: true }).click();
> 8  |   await page.getByRole("button", { name: "Agent 协作", exact: true }).click();
     |                                                                     ^ Error: locator.click: Test timeout of 30000ms exceeded.
  9  |   await page.getByRole("button", { name: "登记工作区", exact: true }).click();
  10 |   await page.getByLabel("工作区名称").fill("Local project");
  11 |   const workspace = await page.request.get("http://127.0.0.1:3310/__fixture__/workspace");
  12 |   await page.getByLabel("本机目录").fill((await workspace.json()).path);
  13 |   await page.getByRole("button", { name: "保存工作区", exact: true }).click();
  14 |   await page.getByRole("button", { name: "新建讨论", exact: true }).click();
  15 |   await page.getByLabel("话题名称").fill("Refund architecture");
  16 |   await page.getByLabel("讨论目标").fill("设计退款架构");
  17 |   await page.getByLabel("选择 Claude Code").check();
  18 |   await page.getByLabel("选择 Antigravity CLI").check();
  19 |   await page.getByRole("button", { name: "创建话题", exact: true }).click();
  20 |   await page.getByLabel("补充要求").fill("增加 REQUIRE-901");
  21 |   await page.getByRole("button", { name: "发送补充", exact: true }).click();
  22 |   await page.getByRole("button", { name: "开始讨论", exact: true }).click();
  23 |   await expect(page.getByText("讨论已完成", { exact: true })).toBeVisible();
  24 |   await expect(page.getByLabel("最终方案")).toContainText("用户补充 REQUIRE-901 已纳入");
  25 |   await expect(page.getByRole("article", { name: /发言/ })).toHaveCount(14);
  26 |   await page.reload();
  27 |   await expect(page.getByLabel("最终方案")).toContainText("状态机与幂等");
  28 |   await page.screenshot({ path: "../../dev-artifacts/agent-collab-20261129/discussion-desktop.png", fullPage: true });
  29 |   await page.setViewportSize({ width: 390, height: 844 });
  30 |   expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  31 |   await page.screenshot({ path: "../../dev-artifacts/agent-collab-20261129/discussion-mobile.png", fullPage: true });
  32 | });
  33 | 
```
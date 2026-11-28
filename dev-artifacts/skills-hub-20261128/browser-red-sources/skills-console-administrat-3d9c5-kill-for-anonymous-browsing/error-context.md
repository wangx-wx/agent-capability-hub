# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: skills-console.spec.ts >> administrator registers a source and publishes a selected skill for anonymous browsing
- Location: test/skills-console.spec.ts:12:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: 'Skills 来源', exact: true })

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
              - button "调用审计" [ref=e40] [cursor=pointer]
          - generic [ref=e45]:
            - generic [ref=e46]: 访问控制
            - generic [ref=e47]:
              - button "用户" [ref=e48] [cursor=pointer]
              - button "角色与授权" [ref=e55] [cursor=pointer]
              - button "API Keys" [ref=e59] [cursor=pointer]
        - generic [ref=e64]:
          - generic [ref=e65]: SQLite 实例 · 正常
          - button "收起侧栏" [expanded] [ref=e68] [cursor=pointer]
    - generic [ref=e72]:
      - banner [ref=e73]:
        - navigation "面包屑" [ref=e75]:
          - button "控制台" [ref=e77] [cursor=pointer]
          - generic [ref=e78]:
            - generic [ref=e79]: /
            - generic [ref=e80]: 概览
        - generic [ref=e81]:
          - generic [ref=e82]: 管理员
          - button "账号菜单" [ref=e83] [cursor=pointer]:
            - generic [ref=e87]: browser-admin
      - main [ref=e90]:
        - generic [ref=e92]:
          - generic [ref=e93]:
            - generic [ref=e94]:
              - heading "欢迎，browser-admin" [level=1] [ref=e95]
              - paragraph [ref=e96]: 查看本地实例运行状态、个人正式调用统计与平台规模，并快速进入服务、授权与审计管理。
            - button "刷新状态" [ref=e98] [cursor=pointer]
          - generic [ref=e105]:
            - generic [ref=e106]:
              - generic [ref=e112]:
                - generic [ref=e113]: MCP 服务
                - generic [ref=e114]: 0 / 0 已启用
              - button "管理" [ref=e115] [cursor=pointer]
            - generic [ref=e119]:
              - generic [ref=e127]:
                - generic [ref=e128]: 平台用户
                - generic [ref=e129]: 1 / 1 启用
              - button "管理" [ref=e130] [cursor=pointer]
            - generic [ref=e134]:
              - generic [ref=e139]:
                - generic [ref=e140]: 自定义角色
                - generic [ref=e141]: 0 个角色
              - button "授权" [ref=e142] [cursor=pointer]
          - generic [ref=e146]:
            - generic [ref=e147]:
              - heading "实例运行状态" [level=2] [ref=e148]
              - generic [ref=e149]:
                - generic [ref=e150]:
                  - generic [ref=e151]:
                    - strong [ref=e152]: API 服务
                    - text: Express · 本地服务进程
                  - generic [ref=e153]: 运行正常
                - generic [ref=e155]:
                  - generic [ref=e156]:
                    - strong [ref=e157]: 数据库
                    - text: SQLite · 单实例持久化
                  - generic [ref=e158]: 已连接
                - generic [ref=e160]:
                  - generic [ref=e161]:
                    - strong [ref=e162]: 有效 API Keys
                    - text: 未吊销且未过期的当前可用凭证
                  - generic [ref=e163]:
                    - generic [ref=e164]: "0"
                    - button "管理 Keys" [ref=e165] [cursor=pointer]
            - generic [ref=e166]:
              - generic [ref=e167]:
                - heading "我的调用统计" [level=2] [ref=e168]
                - paragraph [ref=e169]: 累计包含你全部 API Key 的正式调用。进行中与结果未知仅计入总次数，管理员试调用不计入。
              - generic [ref=e170]:
                - generic [ref=e171]:
                  - generic [ref=e172]: 总次数
                  - strong [ref=e173]: "0"
                - generic [ref=e174]:
                  - generic [ref=e175]: 成功数
                  - strong [ref=e176]: "0"
                - generic [ref=e177]:
                  - generic [ref=e178]: 失败数
                  - strong [ref=e179]: "0"
          - generic [ref=e180]:
            - generic [ref=e181]:
              - generic [ref=e182]:
                - heading "MCP 客户端接入" [level=2] [ref=e183]
                - paragraph [ref=e184]: 使用你的 API Key 作为 Bearer 凭证连接网关；工具列表按角色授权过滤，服务目录授权不会自动开放子工具。
              - group "选择客户端接入示例" [ref=e185]:
                - button "Claude Code" [pressed] [ref=e186] [cursor=pointer]
                - button "Codex" [ref=e188] [cursor=pointer]
                - button "通用 HTTP" [ref=e190] [cursor=pointer]
            - generic [ref=e192]:
              - code [ref=e196]: http://127.0.0.1:5310/mcp
              - button "复制 MCP 地址" [ref=e197] [cursor=pointer]:
                - generic [ref=e201]: 复制地址
            - generic [ref=e202]:
              - generic [ref=e203]: "# CLI 快速添加（local 范围） claude mcp add --transport http --scope local agent-hub http://127.0.0.1:5310/mcp \\ --header \"Authorization: Bearer <platform-api-key>\" # 或写入项目 .mcp.json（通过环境变量引用密钥） { \"mcpServers\": { \"agent-hub\": { \"type\": \"http\", \"url\": \"http://127.0.0.1:5310/mcp\", \"headers\": { \"Authorization\": \"Bearer ${ACH_API_KEY}\" } } } }"
              - button "复制配置片段" [ref=e205] [cursor=pointer]
```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | 
  3  | test("anonymous visitors can open the Skills plaza and enter the login workspace", async ({ page }) => {
  4  |   await page.goto("/#/skills");
  5  |   await expect(page.getByRole("heading", { name: "Skills 广场", exact: true })).toBeVisible();
  6  |   await expect(page.getByLabel("搜索 Skills")).toBeVisible();
  7  |   await expect(page.getByLabel("密码", { exact: true })).toHaveCount(0);
  8  |   await page.getByRole("button", { name: "登录工作台", exact: true }).click();
  9  |   await expect(page.getByLabel("账号")).toBeVisible();
  10 | });
  11 | 
  12 | test("administrator registers a source and publishes a selected skill for anonymous browsing", async ({ page, browser }) => {
  13 |   await page.goto("/");
  14 |   await page.getByLabel("账号").fill("browser-admin");
  15 |   await page.getByLabel("密码", { exact: true }).fill("browser-test-password");
  16 |   await page.getByRole("button", { name: "登录", exact: true }).click();
> 17 |   await page.getByRole("button", { name: "Skills 来源", exact: true }).click();
     |                                                                      ^ Error: locator.click: Test timeout of 30000ms exceeded.
  18 |   await page.getByRole("button", { name: "登记来源", exact: true }).click();
  19 |   await page.getByLabel("GitHub 地址").fill("https://github.com/example/workflows");
  20 |   await page.getByRole("button", { name: "登记", exact: true }).click();
  21 |   await page.getByRole("button", { name: "解析来源", exact: true }).click();
  22 |   const skill = page.getByRole("article", { name: "browser-review", exact: true });
  23 |   await expect(skill).toBeVisible();
  24 |   await skill.getByRole("button", { name: "发布", exact: true }).click();
  25 |   await expect(skill.getByText("已发布", { exact: true })).toBeVisible();
  26 |   const visitor = await browser.newContext();
  27 |   try {
  28 |     const plaza = await visitor.newPage();
  29 |     await plaza.goto(new URL("/#/skills", page.url()).toString());
  30 |     await expect(plaza.getByRole("article", { name: "browser-review", exact: true })).toBeVisible();
  31 |     await expect(plaza.getByRole("article", { name: "special-workflow", exact: true })).toHaveCount(0);
  32 |   } finally { await visitor.close(); }
  33 | });
  34 | 
```
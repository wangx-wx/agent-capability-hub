# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: skills-console.spec.ts >> anonymous visitors can open the Skills plaza and enter the login workspace
- Location: test/skills-console.spec.ts:3:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: 'Skills 广场', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('heading', { name: 'Skills 广场', exact: true }) with timeout 5000ms
  - waiting for getByRole('heading', { name: 'Skills 广场', exact: true })

```

```yaml
- region "Notifications alt+T"
- main:
  - strong: Agent Hub
  - text: 能力中台
  - heading "统一管理 MCP 服务与访问凭证" [level=1]
  - paragraph: 通过原生 MCP 或 REST API 接入下游能力，按角色精确控制工具可见性与调用权限，所有正式调用均写入本地审计记录。
  - strong: 协议接入与差异确认
  - text: 支持 Streamable HTTP、旧版 SSE，以及 OpenAPI / cURL 导入预览确认。
  - strong: 按工具粒度的角色授权
  - text: 未授权工具对调用方默认隐藏并拒绝调用，多角色权限自动取并集。
  - strong: 本地 SQLite 审计与凭证
  - text: 签发独立 API Key，记录每次正式调用的时间、耗时、用户与终态结果。 自托管单实例 · SQLite 持久化 身份验证
  - heading "登录控制台" [level=2]
  - paragraph: 使用管理员或部署者分配的本地账号与密码继续。
  - text: 账号
  - textbox "账号"
  - text: 密码
  - textbox "密码"
  - button "显示密码"
  - button "登录"
```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | 
  3  | test("anonymous visitors can open the Skills plaza and enter the login workspace", async ({ page }) => {
  4  |   await page.goto("/#/skills");
> 5  |   await expect(page.getByRole("heading", { name: "Skills 广场", exact: true })).toBeVisible();
     |                                                                               ^ Error: expect(locator).toBeVisible() failed
  6  |   await expect(page.getByLabel("搜索 Skills")).toBeVisible();
  7  |   await expect(page.getByLabel("密码", { exact: true })).toHaveCount(0);
  8  |   await page.getByRole("button", { name: "登录工作台", exact: true }).click();
  9  |   await expect(page.getByLabel("账号")).toBeVisible();
  10 | });
  11 | 
```
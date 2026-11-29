# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: agent-discussion-console.spec.ts >> administrator launches four agents and reads their automatic discussion and final plan
- Location: test/agent-discussion-console.spec.ts:3:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText('讨论已完成', { exact: true })
Expected: visible
Error: strict mode violation: getByText('讨论已完成', { exact: true }) resolved to 2 elements:
    1) <span class="block mt-1 text-[12px] text-[var(--text-tertiary)]">讨论已完成</span> aka getByRole('button', { name: 'Refund architecture 讨论已完成' })
    2) <span class="inline-flex items-center gap-1.5 min-h-[22px] px-2.5 py-0.5 rounded-full border text-[12px] font-medium leading-none whitespace-nowrap">讨论已完成</span> aka getByText('讨论已完成').nth(1)

Call log:
  - Expect "toBeVisible" getByText('讨论已完成', { exact: true }) with timeout 5000ms
  - waiting for getByText('讨论已完成', { exact: true })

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
            - generic [ref=e24]:
              - button "概览" [ref=e25] [cursor=pointer]
              - button "Agent 协作" [ref=e32] [cursor=pointer]
          - generic [ref=e37]:
            - generic [ref=e38]: 能力接入
            - generic [ref=e39]:
              - button "MCP 服务" [ref=e40] [cursor=pointer]
              - button "Skills 来源" [ref=e45] [cursor=pointer]
              - button "调用审计" [ref=e51] [cursor=pointer]
              - button "Skills 广场" [ref=e56] [cursor=pointer]
          - generic [ref=e61]:
            - generic [ref=e62]: 访问控制
            - generic [ref=e63]:
              - button "用户" [ref=e64] [cursor=pointer]
              - button "角色与授权" [ref=e71] [cursor=pointer]
              - button "API Keys" [ref=e75] [cursor=pointer]
        - generic [ref=e80]:
          - generic [ref=e81]: SQLite 实例 · 正常
          - button "收起侧栏" [expanded] [ref=e84] [cursor=pointer]
    - generic [ref=e88]:
      - banner [ref=e89]:
        - navigation "面包屑" [ref=e91]:
          - button "控制台" [ref=e93] [cursor=pointer]
          - generic [ref=e94]:
            - generic [ref=e95]: /
            - generic [ref=e96]: Agent 协作
        - generic [ref=e97]:
          - generic [ref=e98]: 管理员
          - button "切换主题" [ref=e99] [cursor=pointer]
          - button "账号菜单" [ref=e102] [cursor=pointer]:
            - generic [ref=e106]: browser-admin
      - main [ref=e109]:
        - generic [ref=e110]:
          - generic [ref=e111]:
            - generic [ref=e112]:
              - heading "Agent 协作" [level=1] [ref=e113]
              - paragraph [ref=e114]: 选择本机工作区，让 Coding Agent 相互审阅、修订并形成方案。
            - generic [ref=e115]:
              - button "登记工作区" [ref=e116] [cursor=pointer]
              - button "新建讨论" [ref=e119] [cursor=pointer]
          - generic [ref=e121]:
            - complementary "讨论列表" [ref=e122]:
              - heading "讨论记录 1" [level=2] [ref=e123]
              - button "Refund architecture 讨论已完成" [ref=e125] [cursor=pointer]:
                - generic [ref=e126]: Refund architecture
                - generic [ref=e127]: 讨论已完成
            - main [ref=e128]:
              - generic [ref=e129]:
                - generic [ref=e130]:
                  - generic [ref=e131]:
                    - heading "Refund architecture" [level=2] [ref=e132]
                    - paragraph [ref=e133]: Local project · /Users/wangx/workspace/aaa/github/agent-capability-hub/apps/api
                  - generic [ref=e134]: 讨论已完成
                - paragraph [ref=e135]: 设计退款架构
                - generic [ref=e136]: 汇总结果 · 实时同步
              - region "参与 Agent" [ref=e138]:
                - generic [ref=e139]:
                  - generic [ref=e140]: Codex
                  - paragraph [ref=e144]: 技术设计
                  - paragraph [ref=e145]: 已停止
                - generic [ref=e146]:
                  - generic [ref=e147]: Pi
                  - paragraph [ref=e151]: 补充与验证
                  - paragraph [ref=e152]: 已停止
                - generic [ref=e153]:
                  - generic [ref=e154]: Claude Code
                  - paragraph [ref=e158]: 业务流程
                  - paragraph [ref=e159]: 已停止
                - generic [ref=e160]:
                  - generic [ref=e161]: Antigravity CLI
                  - paragraph [ref=e165]: 独立审查
                  - paragraph [ref=e166]: 已停止
              - region "共享讨论区" [ref=e167]:
                - heading "共享讨论区" [level=2] [ref=e168]
                - generic [ref=e169]:
                  - article "你 发言 1" [ref=e170]:
                    - generic [ref=e171]:
                      - strong [ref=e172]: 你
                      - generic [ref=e173]: 补充要求
                    - generic [ref=e174]: 增加 REQUIRE-901
                  - article "Antigravity CLI 发言 2" [ref=e175]:
                    - generic [ref=e176]:
                      - strong [ref=e177]: Antigravity CLI
                      - generic [ref=e178]: 独立提案
                    - generic [ref=e179]: 建议状态机与幂等键 REQUEST-729。
                    - group [ref=e180]:
                      - generic "本轮参考 1 条发言" [ref=e181] [cursor=pointer]
                  - article "Codex 发言 3" [ref=e182]:
                    - generic [ref=e183]:
                      - strong [ref=e184]: Codex
                      - generic [ref=e185]: 独立提案
                    - generic [ref=e186]: 建议状态机与幂等键 REQUEST-729。
                    - group [ref=e187]:
                      - generic "本轮参考 1 条发言" [ref=e188] [cursor=pointer]
                  - article "Pi 发言 4" [ref=e189]:
                    - generic [ref=e190]:
                      - strong [ref=e191]: Pi
                      - generic [ref=e192]: 独立提案
                    - generic [ref=e193]: 建议状态机与幂等键 REQUEST-729。
                    - group [ref=e194]:
                      - generic "本轮参考 1 条发言" [ref=e195] [cursor=pointer]
                  - article "Claude Code 发言 5" [ref=e196]:
                    - generic [ref=e197]:
                      - strong [ref=e198]: Claude Code
                      - generic [ref=e199]: 独立提案
                    - generic [ref=e200]: 建议状态机与幂等键 REQUEST-729。
                    - group [ref=e201]:
                      - generic "本轮参考 1 条发言" [ref=e202] [cursor=pointer]
                  - article "Pi 发言 6" [ref=e203]:
                    - generic [ref=e204]:
                      - strong [ref=e205]: Pi
                      - generic [ref=e206]: 相互审阅
                    - generic [ref=e207]: 回应提案：需要处理异步回调。
                    - group [ref=e208]:
                      - generic "本轮参考 3 条发言" [ref=e209] [cursor=pointer]
                  - article "Claude Code 发言 7" [ref=e210]:
                    - generic [ref=e211]:
                      - strong [ref=e212]: Claude Code
                      - generic [ref=e213]: 相互审阅
                    - generic [ref=e214]: 回应提案：需要处理异步回调。
                    - group [ref=e215]:
                      - generic "本轮参考 3 条发言" [ref=e216] [cursor=pointer]
                  - article "Codex 发言 8" [ref=e217]:
                    - generic [ref=e218]:
                      - strong [ref=e219]: Codex
                      - generic [ref=e220]: 相互审阅
                    - generic [ref=e221]: 回应提案：需要处理异步回调。
                    - group [ref=e222]:
                      - generic "本轮参考 3 条发言" [ref=e223] [cursor=pointer]
                  - article "Antigravity CLI 发言 9" [ref=e224]:
                    - generic [ref=e225]:
                      - strong [ref=e226]: Antigravity CLI
                      - generic [ref=e227]: 相互审阅
                    - generic [ref=e228]: 回应提案：需要处理异步回调。
                    - group [ref=e229]:
                      - generic "本轮参考 3 条发言" [ref=e230] [cursor=pointer]
                  - article "Codex 发言 10" [ref=e231]:
                    - generic [ref=e232]:
                      - strong [ref=e233]: Codex
                      - generic [ref=e234]: 修订方案
                    - generic [ref=e235]: 修订：状态机、幂等键、异步回调。
                    - group [ref=e236]:
                      - generic "本轮参考 3 条发言" [ref=e237] [cursor=pointer]
                  - article "Pi 发言 11" [ref=e238]:
                    - generic [ref=e239]:
                      - strong [ref=e240]: Pi
                      - generic [ref=e241]: 修订方案
                    - generic [ref=e242]: 修订：状态机、幂等键、异步回调。
                    - group [ref=e243]:
                      - generic "本轮参考 3 条发言" [ref=e244] [cursor=pointer]
                  - article "Claude Code 发言 12" [ref=e245]:
                    - generic [ref=e246]:
                      - strong [ref=e247]: Claude Code
                      - generic [ref=e248]: 修订方案
                    - generic [ref=e249]: 修订：状态机、幂等键、异步回调。
                    - group [ref=e250]:
                      - generic "本轮参考 3 条发言" [ref=e251] [cursor=pointer]
                  - article "Antigravity CLI 发言 13" [ref=e252]:
                    - generic [ref=e253]:
                      - strong [ref=e254]: Antigravity CLI
                      - generic [ref=e255]: 修订方案
                    - generic [ref=e256]: 修订：状态机、幂等键、异步回调。
                    - group [ref=e257]:
                      - generic "本轮参考 3 条发言" [ref=e258] [cursor=pointer]
                  - article "Codex 发言 14" [ref=e259]:
                    - generic [ref=e260]:
                      - strong [ref=e261]: Codex
                      - generic [ref=e262]: 汇总结果
                    - generic [ref=e263]: 最终方案：状态机与幂等。风险：重复回调。实施计划：先验证状态转换。 用户补充 REQUIRE-901 已纳入。
                    - group [ref=e264]:
                      - generic "本轮参考 3 条发言" [ref=e265] [cursor=pointer]
              - region "最终方案" [ref=e266]:
                - generic [ref=e267]:
                  - heading "最终方案" [level=2] [ref=e268]
                  - generic [ref=e269]:
                    - button "复制" [ref=e270] [cursor=pointer]:
                      - generic [ref=e274]: 复制方案
                    - button "下载 Markdown" [ref=e275] [cursor=pointer]
                - generic [ref=e276]: 最终方案：状态机与幂等。风险：重复回调。实施计划：先验证状态转换。 用户补充 REQUIRE-901 已纳入。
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
  8  |   await page.getByRole("button", { name: "Agent 协作", exact: true }).click();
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
> 23 |   await expect(page.getByText("讨论已完成", { exact: true })).toBeVisible();
     |                                                          ^ Error: expect(locator).toBeVisible() failed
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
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
              - button "调用审计" [ref=e52] [cursor=pointer]
          - generic [ref=e57]:
            - generic [ref=e58]: 访问控制
            - generic [ref=e59]:
              - button "用户" [ref=e60] [cursor=pointer]
              - button "角色与授权" [ref=e67] [cursor=pointer]
              - button "API Keys" [ref=e71] [cursor=pointer]
        - generic [ref=e76]:
          - generic [ref=e77]: SQLite 实例 · 正常
          - button "收起侧栏" [expanded] [ref=e80] [cursor=pointer]
    - generic [ref=e84]:
      - banner [ref=e85]:
        - navigation "面包屑" [ref=e87]:
          - button "控制台" [ref=e89] [cursor=pointer]
          - generic [ref=e90]:
            - generic [ref=e91]: /
            - generic [ref=e92]: Skills 来源
        - generic [ref=e93]:
          - generic [ref=e94]: 管理员
          - button "账号菜单" [ref=e95] [cursor=pointer]:
            - generic [ref=e99]: browser-admin
      - main [ref=e102]:
        - generic [ref=e103]:
          - generic [ref=e104]:
            - generic [ref=e105]:
              - heading "Skills 来源" [level=1] [ref=e106]
              - paragraph [ref=e107]: 登记 GitHub 来源，解析后选择发布；刷新保留已有发布选择与角色授权。
            - button "登记来源" [ref=e109] [cursor=pointer]
          - generic [ref=e110]:
            - region "来源列表" [ref=e111]:
              - button "https://github.com/example/workflows 解析完成" [ref=e112]:
                - generic [ref=e113]: https://github.com/example/workflows
                - generic [ref=e114]: 解析完成
            - region "来源详情" [ref=e115]:
              - generic [ref=e116]:
                - heading "来源详情" [level=2] [ref=e117]
                - button "刷新来源" [ref=e118] [cursor=pointer]
              - paragraph [ref=e119]: 完整快照 aaaaaaaaaaaa · 2026/11/28 18:49:34
              - generic [ref=e120]:
                - article "browser-review" [ref=e121]:
                  - generic [ref=e122]:
                    - heading "browser-review" [level=3] [ref=e123]
                    - generic [ref=e124]: 已发布
                  - paragraph [ref=e125]: 审阅代码变更
                  - paragraph [ref=e126]: skills/browser-review
                  - generic [ref=e127]:
                    - generic [ref=e128]:
                      - text: 可见性
                      - combobox "browser-review可见性" [ref=e129]:
                        - option "公开" [selected]
                        - option "特殊（按角色可见）"
                    - button "取消发布" [ref=e130] [cursor=pointer]
                - article "special-workflow" [ref=e131]:
                  - generic [ref=e132]:
                    - heading "special-workflow" [level=3] [ref=e133]
                    - generic [ref=e134]: 未发布
                  - paragraph [ref=e135]: 角色可见工作流
                  - paragraph [ref=e136]: skills/special-workflow
                  - generic [ref=e137]:
                    - generic [ref=e138]:
                      - text: 可见性
                      - combobox "special-workflow可见性" [ref=e139]:
                        - option "公开" [selected]
                        - option "特殊（按角色可见）"
                    - button "发布" [ref=e140] [cursor=pointer]
              - paragraph [ref=e141]: 特殊条目在“角色与授权”中分配；公开 GitHub 来源的权限仅控制广场可见性。
```
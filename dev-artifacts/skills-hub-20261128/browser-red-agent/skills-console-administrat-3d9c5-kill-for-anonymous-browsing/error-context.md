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
  - main [ref=e3]:
    - generic [ref=e4]:
      - generic [ref=e5]: Agent Hub
      - button "进入工作台" [ref=e16] [cursor=pointer]
    - generic [ref=e17]:
      - heading "Skills 广场" [level=1] [ref=e18]
      - paragraph [ref=e19]: 发现管理员精选的工作流能力，从来源仓库安装到你的 Agent。
      - searchbox "搜索 Skills" [ref=e22]
      - generic [ref=e23]:
        - article "browser-review" [ref=e24]:
          - heading "browser-review" [level=2] [ref=e25]
          - paragraph [ref=e26]: 审阅代码变更
          - link "https://github.com/example/workflows" [ref=e27] [cursor=pointer]:
            - /url: https://github.com/example/workflows
          - paragraph [ref=e28]: skills/browser-review · 默认分支
          - paragraph [ref=e29]: 快照 aaaaaaaaaaaa · 2026/11/28 18:53:37
          - generic [ref=e30]:
            - paragraph [ref=e31]: 安装跟随来源分支
            - button "复制安装命令" [ref=e32] [cursor=pointer]
        - article "special-workflow" [ref=e33]:
          - heading "special-workflow" [level=2] [ref=e34]
          - paragraph [ref=e35]: 角色可见工作流
          - link "https://github.com/example/workflows" [ref=e36] [cursor=pointer]:
            - /url: https://github.com/example/workflows
          - paragraph [ref=e37]: skills/special-workflow · 默认分支
          - paragraph [ref=e38]: 快照 aaaaaaaaaaaa · 2026/11/28 18:53:37
          - generic [ref=e39]:
            - paragraph [ref=e40]: 安装跟随来源分支
            - button "复制安装命令" [ref=e41] [cursor=pointer]
```
# Skills 广场实施与 TDD 边界

## 授权与依据

2026-11-28，用户指示“开始按照 tdd 实施吧”，并确认以下三类公共测试边界。依据 [来源规格](20261127-skills-github-discovery.md) 和 [最终复核](../discussions/20261128-skills-hub-discovery/005-CODEX-final-review.md) 实施，来源跟随可变 ref，安装器使用 `skills@latest`。

| 已确认边界 | 验证内容 | 不覆盖 |
| --- | --- | --- |
| 管理/广场 HTTP API | 来源登记、解析、发布、权限、刷新和命令；真实 SQLite，通过 API 验证持久化 | 页面操作 |
| 外部 GitHub/raw HTTP | 受控 HTTP 来源验证固定 commit、树截断、限流、预算和取消 | GitHub 生产可用性 |
| 浏览器用户操作 | 登记、发布、匿名浏览、复制命令及特殊条目可见性 | 所有浏览器组合 |

不测试私有方法或 mock 内部协作者。一次一个行为：失败测试 → 最少实现 → 相关检查 → 提交。正式夹具在项目测试目录；研究脚本及开发输出在 `dev-artifacts/skills-hub-20261128/`。服务器、数据库、连接、计时器和浏览器在测试后释放。

## 实施契约

- 从 `origin/main` 建立 `dev_skills_hub_261128` 并带入已提交的讨论/规格；未经用户确认不合入 main，不推送。
- `POST /api/admin/skill-sources` 登记 GitHub URL，可提供 `ref`/`subpath` 明确目录 URL 歧义；`GET /api/admin/skill-sources` 读取来源与最近解析状态。
- `POST /api/admin/skill-sources/:id/refresh` 触发受预算限制的解析；`GET /api/admin/skill-sources/:id` 返回来源、完整快照中的条目和解析提示。
- `PATCH /api/admin/skills/:id` 更新发布/可见性；角色授权复用既有 resource ID 与角色 API。
- `GET /api/skills` 无登录返回公开已发布且非 missing 条目，登录后按角色并集增加特殊条目；`GET /api/skills/:id/command?agent=...` 在同一可见性边界下生成命令。
- 控制台增加管理员“Skills 来源”；公开入口 `#/skills` 独立于登录工作台，提供搜索、来源信息、快照时间和命令复制。
- 来源与成功快照分离保存；条目保留稳定 resource ID、发布状态及授权；失败或 incomplete 不覆盖成功快照。
- 同一来源同时只允许一个刷新，避免旧结果覆盖新结果；HTTP 断开或应用关闭取消解析。无需后台任务系统。

## 验证顺序

1. 来源登记/读取及管理员边界 → API 测试。
2. 固定 SHA 的发现规则与预算 → API + 受控 GitHub/raw HTTP。
3. 发布/权限/命令与刷新保护 → API 生命周期测试。
4. 广场和管理页面闭环 → Playwright。
5. 全量后端测试、类型检查、构建和相关浏览器回归；逐个生产文件检查物理行数。

CLI 兼容实验只验证第三方 CLI；平台 missing、事务保护、预算和取消在对应功能的 TDD 中验证，不再作为“业务编码前 CLI 必须通过”的门槛。已提交的 16/16 报告仅代表其已执行项通过。

## 进度

- 基线：现有后端 45 文件、62 测试通过。本机沙箱禁止监听，HTTP 测试使用获准的沙箱外运行。
- 后续切片与验证记录随对应提交更新。

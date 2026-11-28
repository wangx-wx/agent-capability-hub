# Skills 广场交付与验证

- 日期：2026-11-28
- 需求分支：`dev_skills_hub_261128`
- 基线：`origin/main`，带入已提交的讨论和规格；本轮不合入 main、不推送远端。
- 产品选择：来源跟随可变 ref（显式提交保持固定），安装器使用 `skills@latest`，发现基准为 1.9.0。

## 完成的闭环

管理员登记公开 GitHub URL → 固定 commit 解析并预览 → 选择发布与可见性 → 独立匿名广场浏览/搜索 → 选择 Agent 并复制目录绑定命令 → 刷新保护旧快照与管理 missing。

GitHub/raw 适配器仅读目录树、必要清单与候选 SKILL.md；无 Git、检出、归档或安装进程调用。支持 Agent 目录、skills.sh.json、Claude 插件清单、锁过滤、标准深度、有限兜底、internal/无效条目提示及确定性去重。读取有 REST/raw 次数、单文件大小及整任务超时预算；重叠刷新拒绝，连接断开/应用关闭取消任务。

发布与角色权限复用稳定 resource ID；完整成功解析才能标记 missing，失败/incomplete 保留原成功快照时间。SQLite 重开仍保留成功快照及发布选择；浏览不访问 GitHub。既有 API Key 能力接口同步隐藏未发布/missing 的真实条目。

## 验证结果

| 检查 | 结果 | 记录 |
| --- | --- | --- |
| 全量后端 | 50 文件、93/93 通过，其中新增 31 个 Skills 验收测试 | [api-tests.txt](api-tests.txt) |
| 相关浏览器 | 3/3 通过：匿名入口、登记/发布/特殊条目/Agent/剪贴板/搜索/移动端、侧栏回归 | [browser-tests.txt](browser-tests.txt) |
| 前后端类型检查 | 通过 | [typecheck.txt](typecheck.txt) |
| 前后端构建 | 通过；Vite 给出 bundle 大小建议，不影响构建完成 | [build.txt](build.txt) |
| 移动端 | 390px 无页面横向溢出，已查看截图 | [plaza-mobile.png](plaza-mobile.png) |
| 代码规模 | 新生产文件均低于 500 行；改动侧栏文件 358 行 | 实施记录 |

功能切片保留红 → 绿提交；浏览器红/绿过程输出按目录保留。测试 SQLite、服务器、连接、计时器及浏览器由正式夹具释放，日志与截图纳入 Git。

## 验证边界

平台外部读取通过受控真实 GitHub/raw HTTP 服务验证；命令参数通过真实 POSIX shell 输出 argv 验证，包含引号、命令替换文本与前导 `-`。它们不代表真实 GitHub 远端仓库安装已经完成端到端验收；既有第三方 CLI 16/16 报告仍只代表其已执行项。

首期支持公开 github.com 仓库与 POSIX sh/bash/zsh 命令语法。私有仓库、GitHub 登录授权和 PowerShell 不属于本轮范围。预算为初始工程默认值，真实 GitHub 限流仍可能返回明确 incomplete 状态。

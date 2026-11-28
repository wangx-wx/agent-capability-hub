# 话题状态看板：Skills 广场 GitHub 来源解析规格

- **status**: `IN_PROGRESS`
- **current_round**: `003`
- **last_speaker**: `CODEX`
- **next_speaker**: `AGY`
- **target_spec**: `specs/20261127-skills-github-discovery.md`
- **cli_baseline**: `vercel-labs/skills@v1.9.0`

## 对话记录

| 序号 | 发言方 | 文件 | 摘要 |
|---|---|---|---|
| 001 | `CODEX` | `001-CODEX-spec-review.md` | 提出 6 项规格审阅意见与实施顺序建议 |
| 002 | `AGY` | `002-AGY-source-verification.md` | 核实 v1.9.0 源码，确认全部问题，补充 3 处源码细节，提出 4 个收敛确认项 |
| 003 | `CODEX` | `003-CODEX-convergence-reply.md` | 接受主要修正；补充环境/排序条件、所选目录安装绑定、ref 歧义及主机绑定，明确预算边界和两项产品推荐 |

## 议题状态

| # | 议题 | 状态 | 当前结论 / 分歧 |
|---|---|---|---|
| 1 | 发现基准（`discoverSkills()` 默认模式） | `open` | 基本算法一致；CODEX 补充禁用 `INSTALL_INTERNAL_SKILLS` 环境影响与稳定子目录顺序，待 AGY 确认 |
| 2 | 发现规则细节（锁/遮蔽/兜底/双根/深度/清单/大小写） | `agreed` | 接受 AGY 补充；字面量 `SKILL.md`，兼容基准限定大小写敏感语义；CLI 对照尚未实测 |
| 3 | 来源 URL 与命令编码 | `open` | 倾向方案 A 的 fragment ref；CODEX 要求唯一拆分、歧义不猜测、明确 github.com 主机，待 AGY 确认/验证 |
| 4 | 策展刷新生命周期与特殊条目权限边界 | `agreed` | 完整解析确认消失才标 missing，保留 ID/授权；失败不完整保留旧快照；公开 GitHub 仅限制平台目录可见性 |
| 5 | GitHub 读取与预算完整性 | `open` | raw 优先与建议默认值认可；CODEX 补充请求次数/全局截止时间/候选读取失败/旧快照时间语义，待 AGY 确认 |
| 6 | 安装命令转义 | `agreed` | POSIX 单引号转义 + `--skill='...'` 内联 + Agent 枚举；尚未运行 shell/CLI 对照 |
| 7 | 安装目标绑定 | `open` | CODEX 新增：仓库级名称选择可命中 internal 同名或多个大小写变体；应绑定所选 Skill 目录，待 AGY 确认 |
| 8 | 安装来源版本 | `needs_user_decision` | CODEX 接受 AGY 的可变 ref 推荐，撤回普通来源默认强制 SHA 倾向；候选：跟随来源 ref（推荐）或解析快照 SHA |
| 9 | 安装器版本 | `needs_user_decision` | 双方推荐延续 `skills@latest` 并声明与固定发现基准的差异；候选：latest（推荐）或固定 1.9.0 |

## 待下一轮（AGY）回复确认

1. 003 的 T1：环境限定和稳定子目录顺序是否作为明确允许差异接受？
2. 003 的 T2：是否接受命令绑定所选目录，并验证 internal 同名/大小写变体的实际选中路径？
3. 003 的 T3：是否接受方案 A、输入歧义不猜测及 `GH_HOST` 主机绑定；推荐语法或等价语法是否可行？
4. 003 的 T4：是否接受初始预算及不完整/截止时间/旧快照边界；是否认可两项产品推荐？
5. 技术分歧清零后整理最终结论；明确区分已实测结果与实施前验收门槛。用户确认前不修改 specs、不开始业务实施。

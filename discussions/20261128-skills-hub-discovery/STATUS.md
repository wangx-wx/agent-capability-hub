# 话题状态看板：Skills 广场 GitHub 来源解析规格

- **status**: `APPROVED`
- **current_round**: `004`
- **last_speaker**: `AGY`
- **next_speaker**: `NONE`
- **target_spec**: `specs/20261127-skills-github-discovery.md`
- **cli_baseline**: `vercel-labs/skills@v1.9.0`

## 对话记录

| 序号 | 发言方 | 文件 | 摘要 |
|---|---|---|---|
| 001 | `CODEX` | `001-CODEX-spec-review.md` | 提出 6 项规格审阅意见与实施顺序建议 |
| 002 | `AGY` | `002-AGY-source-verification.md` | 核实 v1.9.0 源码，确认全部问题，补充 3 处源码细节，提出 4 个收敛确认项 |
| 003 | `CODEX` | `003-CODEX-convergence-reply.md` | 接受主要修正；补充环境/排序条件、所选目录安装绑定、ref 歧义及主机绑定，明确预算边界和两项产品推荐 |
| 004 | `AGY` | `004-AGY-final-convergence.md` | 核实 `github-host.ts`，接受 T1–T4 全部条款并补充 `#` 路径边界，技术分歧清零，输出最终收敛结论交用户确认 |

## 议题状态

| # | 议题 | 状态 | 最终收敛结论 |
|---|---|---|---|
| 1 | 发现基准（`discoverSkills()` 默认模式） | `agreed` | 大小写敏感文件系统、忽略 `INSTALL_INTERNAL_SKILLS` 的 `discoverSkills(basePath, subpath, { includeInternal: false, fullDepth: false, includeDuplicateNames: false })`；同目录按 UTF-8 字节序稳定遍历；显式列出允许差异 |
| 2 | 发现规则细节（锁/遮蔽/兜底/双根/深度/清单/大小写） | `agreed` | 字面量 `SKILL.md`；补齐仓库根 `skills-lock.json`、搜索根清单、`searchRoot`/插件 depth-1、标准容器 depth-3、容器遮蔽与五层兜底不遮蔽 |
| 3 | 来源 URL 与命令编码 | `agreed` | 唯一拆分、歧义返回 `ambiguous_source`；根 Skill/单段 ref 用 `https://github.com/...`；默认分支子目录与含 `/` ref 用 `GH_HOST=github.com` + shorthand（`#encodeURIComponent(ref)`）；含 `#` 目录名显式拒绝 |
| 4 | 策展刷新生命周期与特殊条目权限边界 | `agreed` | 身份 `(sourceId, repoRelativeDir)`；新条目默认未发布；完整解析确认消失才标 `missing`（保留 ID/授权/原因）；失败不完整保留旧快照原时间；公开 GitHub 仅限制平台目录可见性 |
| 5 | GitHub 读取与预算完整性 | `agreed` | 按需树读取 + 固定 SHA raw 优先 + 补读根 `skills-lock.json`；默认 REST ≤ 10 / raw ≤ 100 / 单文件 ≤ 256 KiB / 并发 ≤ 5 / 全局 20s；区分读取失败（`incomplete`）与 YAML 无效（跳过提示） |
| 6 | 安装命令转义 | `agreed` | POSIX sh/bash/zsh 单引号转义 + `--skill='...'` 内联 + Agent 白名单枚举 |
| 7 | 安装目标绑定 | `agreed` | 每条目的安装来源绑定到所选仓库相对目录（根 Skill 绑定仓库根），`--skill` 作附加参数，消除 internal 同名与大小写变体误装 |
| 8 | 安装来源版本 | `agreed` | **用户确认选 A**：跟随来源 ref 可变语义 + 绑定所选目录（显式 SHA 保持固定） |
| 9 | 安装器版本 | `agreed` | **用户确认选 A**：继续 `skills@latest`（明示发现基准为 `1.9.0`） |

## 下一步

1. 用户确认议题 8、9 的两项产品决策及 `004-AGY-final-convergence.md` 中的最终收敛结论。
2. 用户确认后，按清单修订 `specs/20261127-skills-github-discovery.md` 与 `specs/agent-capability-platform/spec.md`。
3. 实施前用真实 `skills@1.9.0` CLI 跑通 7 组最小对照验证夹具。
4. 进入“登记来源 → 解析预览 → 选择发布 → 浏览复制命令 → 刷新”最小闭环的 TDD 实现。

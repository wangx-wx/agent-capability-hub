# Skills 广场 GitHub 来源解析规格

## 状态

首期业务已实现（2026-11-28），记录 Skills 广场如何从 GitHub 地址发现 Skills、策展刷新与生成安装命令。实施与公共测试边界见 [实施记录](20261128-skills-hub-implementation.md)，交付仍在需求分支待用户确认合并。本文的 CLI 发现行为基线为 npm `skills@1.9.0`（对应源码标签 `vercel-labs/skills@v1.9.0`）。

- 本文细化并取代 [产品方向稿](agent-capability-platform/spec.md) 中“Skills 安装器解析能力尚未调研”及“仓库版本策略/刷新策略待定”的相关未决条款；不改变广场不托管 Skill 文件、由用户本地 CLI 安装的产品边界。
- 2026-11-28 修订：纳入 `discussions/20261128-skills-hub-discovery/` 讨论收敛结果——明确 `discoverSkills()` 发现基准与允许差异，补齐 `skills-lock.json` / 双根目录 / 遮蔽 / 五层兜底 / 深度 / 插件清单 / 大小写规则，明确安装目标绑定所选目录与主机/参数转义契约，定义策展刷新与 `missing` 生命周期、GitHub API 请求预算及两项产品决策（来源跟随可变 ref、命令使用 `npx skills@latest add`）。

## 目标

管理员登记公开 GitHub 仓库或目录地址后，广场按确定规则发现该来源中标准 Skills CLI 默认可发现的 Skills；管理员可预览、策展发布并配置特殊条目角色可见性；用户浏览广场并复制标准安装命令，在本机通过 `skills` CLI 从原仓库安装。

广场自身只取得发现列表和展示所需元数据，不下载仓库或 Skill 的完整内容。

## 硬性约束

- 平台解析流程不得执行 `git clone`、`checkout` 或其他仓库检出操作（本地 CLI 自身的 clone 行为不受平台约束）。
- 不下载 zip/tar 等仓库归档，不获取 Skill 目录中的脚本、参考资料或其他资源文件。
- 只读取 GitHub API 返回的提交/目录树，以及发现规则需要的清单文件和候选 `SKILL.md`；文件内容优先通过固定 commit SHA 的 `raw.githubusercontent.com` 读取。
- 若 API 或 raw 读取无法满足解析要求，返回可理解的错误或不完整（`incomplete`）状态；不得以 clone 作为回退。
- GitHub API / raw 读取失败、限流或超预算，不能被静默解释为“仓库没有 Skills”。
- 广场浏览一律读取平台已存快照；仅管理员触发解析或刷新时访问 GitHub。

## 来源范围与数据解耦

首期支持公开 `github.com` 仓库地址，包括：

- 仓库地址：`https://github.com/{owner}/{repo}`
- 指定分支/标签/提交下的目录地址：`https://github.com/{owner}/{repo}/tree/{ref}[/{path}]`
- 指向单个 Skill 目录的上述目录地址

来源规范化与数据边界：

- 拒绝非 `github.com` 主机、路径穿越（`..`）、文件地址（`/blob/...`）和不支持的 URL 形式。
- 对 `/tree/...` 地址做 `(ref, subpath)` 拆分时，**仅在存在唯一有效拆分时直接解析**；若存在多组均合法的 `(ref, subpath)` 候选（例如 `feature` 与 `feature/foo` 均存在且对应路径合法），返回 `ambiguous_source` 请管理员明确，不得静默猜测“最长 ref”。消歧请求计入总预算，预算内无法消歧时返回 `incomplete`。
- 短 SHA / tag / 分支名通过 GitHub API 解析并固定到 40 位 commit SHA；一次解析任务中的目录树与所有文件读取必须使用同一个 commit SHA。
- **来源配置、成功解析快照、管理员策展发布与角色授权分表持久化**：刷新只更新快照与刷新状态，不得覆盖或重建管理员已有的发布选择和角色授权。
- 私有仓库和 GitHub 登录授权不属于首期范围，首期不要求用户提供 GitHub Token。

## 发现基准与规则

### 发现基准与允许差异

目录发现的唯一基准为：**大小写敏感文件系统、未启用 `INSTALL_INTERNAL_SKILLS` 环境变量**下的 `vercel-labs/skills@v1.9.0` `src/skills.ts`：

```ts
discoverSkills(basePath, subpath, {
  includeInternal: false,
  fullDepth: false,
  includeDuplicateNames: false,
})
```

平台自身的 internal 过滤不受服务端进程环境变量影响。以下差异为规格明确允许项（不承诺与整个 CLI 的每条代码路径完全相同）：

1. **不对齐 `src/blob.ts` 白名单快速路径**：不模拟其忽略 `skills-lock.json` / 插件清单或大小写不敏感匹配 `skill.md` 的行为。
2. **不模拟 `add --skill NAME` 的隐式回退**：CLI 在指定 `--skill` 未命中时会自动开启 `fullDepth: true`（`src/add.ts:1666-1669`）且自动开启 `includeInternal: true`（`src/add.ts:2675-2679`）；广场目录发现不触发这两项回退。
3. **稳定遍历顺序**：CLI 直接遍历 `readdir()` 返回顺序（`src/skills.ts:295-318`），不同系统下可能不同；平台在严格保持 CLI 搜索阶段顺序的前提下，同一目录内的子目录按名称的 **UTF-8 字节序** 稳定遍历，以确定同名保留项。

### 两类“根目录”定义

- **仓库根目录（`repoRoot`）**：仓库顶层目录，用于读取 `skills-lock.json`（`src/skills.ts:198`）及计算 Skill 相对路径以判定是否位于 `AGENT_PROJECT_SKILL_DIRS`（`src/skills.ts:224`）。
- **搜索根目录（`searchRoot`）**：无 `subpath` 时等于 `repoRoot`；指定 `subpath` 时为 `subpath` 指向的目录。用于读取 `skills.sh.json`、`.claude-plugin/marketplace.json`、`.claude-plugin/plugin.json`，以及所有约定容器和五层兜底的遍历起点。

### 发现流程

1. **`skills-lock.json` 预过滤（仓库级）**：从 `repoRoot` 读取 `skills-lock.json`（固定 SHA raw 返回 404 按不存在处理；JSON 损坏按无效锁文件忽略）。若某个 Skill 位于 `AGENT_PROJECT_SKILL_DIRS` 下，且其规范化名称或目录名命中锁文件记录，则视为仓库自身安装的第三方能力并跳过（该规则同样适用于 `searchRoot` 自身的 root `SKILL.md`）。
2. **搜索根直指 Skill 提前返回**：若 `searchRoot` 自身存在字面量 `SKILL.md`，且解析有效、非 internal、未被 `skills-lock.json` 过滤，则将该目录作为唯一结果并立即结束默认发现。
3. **优先级目录与清单遍历**：按 CLI 顺序搜索以下目录，其中：
   - **depth-1（仅直接子目录）**：`searchRoot` 本身，以及从 `searchRoot/.claude-plugin/marketplace.json` 和 `searchRoot/.claude-plugin/plugin.json` 解析出的本地路径（以 `./` 开头的 `skills` 条目取其父目录，并总是额外追加对应 `pluginBase/skills`；跳过远程 `source` 对象）。
   - **depth-3（最多向下三层）**：`searchRoot/skills`、`searchRoot/skills/.curated`、`searchRoot/skills/.experimental`、`searchRoot/skills/.system`、`searchRoot/<agent-project-skill-dir>`（清单与 `skills@1.9.0` 保持一致），以及 `searchRoot/skills.sh.json` 中 `paths` 声明的合法仓库内相对目录（必须以 `./` 开头、不含 `\`、规范化后非 `.` 且不越界，见 `src/skills-sh-config.ts:20-46`）。
   - **容器遮蔽规则**：遍历上述目录时，一旦遇到某个子目录存在字面量 `SKILL.md`，**无论该文件解析成功、YAML/字段无效、属于 internal、重名跳过还是命中 `skills-lock.json`**，均立即停止向其更深层子目录继续遍历（`src/skills.ts:284-307`）；始终跳过 `.git`、`node_modules`、`dist`、`build`、`__pycache__`。
4. **五层递归兜底（不遮蔽）**：若上述位置与清单均未产出任何有效 Skill（`skills.length === 0`），从 `searchRoot` 起执行 `depth = 0..5` 的有限深度递归兜底（忽略前述 5 个跳过目录）。兜底遇到含 `SKILL.md` 的目录时记录后**继续遍历其子目录**，不套用容器遮蔽规则（`src/skills.ts:131-153`）；同一 `SKILL.md` 路径通过已解析集合去重，不重复解析。
5. **同名去重**：沿用 `skills.ts` 大小写敏感的 `seenNames` 首个发现保留规则。

### 有效 Skill 判定

- Skill 目录中存在**字面量 `SKILL.md`**（模拟大小写敏感文件系统语义）。
- frontmatter 可解析为 YAML，且 `name` 与 `description` 均为非空字符串（经与 CLI 一致的 `sanitizeMetadata` 清理控制字符后仍非空）。
- `metadata.internal` 为布尔 `true`、字符串 `"true"` 或 `"1"` 时，从广场默认发现结果中排除。

## GitHub 读取流程与请求预算

1. 规范化输入 URL，通过 GitHub Repository / Ref API 消歧并固定 40 位 commit SHA。
2. 按需读取目标目录树（`subpath` 存在时优先定位并读取其子树，不依赖未证实的 `git/trees/{sha}:{subpath}` 语法，按 API 明确支持的 commit/tree SHA 定位与下钻实现）；若树响应标记 `truncated`，按 tree SHA 分段补齐。
3. 文件内容读取（`repoRoot/skills-lock.json`、`searchRoot/skills.sh.json`、`.claude-plugin/*.json` 与候选 `SKILL.md`）**优先走固定 commit SHA 的 `raw.githubusercontent.com`**，不消耗 GitHub REST API 匿名配额，但仍须处理 raw 的限流与失败。
4. **首期初始工程默认预算**（不为此新增配置页面，后续可按运行数据调整）：
   - GitHub REST API 请求次数上限：**10 次**（按实际请求计，含重试）；
   - `raw.githubusercontent.com` 请求次数上限：**100 次**（按实际请求计，含重试）；
   - 单文件大小上限：**256 KiB**；
   - 文件读取并发上限：**5**；
   - 单次解析任务全局截止时间：**20 秒**（超时统一取消在途网络请求，非单请求超时）。
5. **完整性边界**：
   - `repoRoot/skills-lock.json` 的固定 SHA raw 返回 `404` 视作文件不存在；
   - 已知候选文件读取失败、限流、超大小、超预算、任务超时或截断树无法在预算内补齐时，整体解析结果必须标记为 `incomplete`，**不得**将其当作无效 YAML 静默跳过；
   - 文件已完整读取但 YAML 语法错误或必填字段缺失/类型错误时，跳过该条目并在解析结果中给出可见提示，不影响其他有效条目。

## 安装命令契约

1. **已确认产品决策**：
   - **来源版本语义**：跟随来源 `ref` 的可变语义（默认分支来源跟随默认分支，单段/多段分支跟随该分支；管理员显式输入 40 位 commit SHA 时保持固定）。解析快照仅代表目录视图与追溯记录，本地执行安装时内容可能较展示快照更新。
   - **安装器版本**：继续生成 `npx skills@latest add`，明确发现基准固定为 `skills@1.9.0`，不承诺未来所有 CLI 版本与快照永久一致。
   - 短 commit SHA 在成功解析后使用完整 40 位 SHA 生成安装命令，保持该来源的提交固定语义。
2. **绑定所选 Skill 目录**：每个条目的安装来源必须绑定到该条目已解析的仓库相对目录（仓库根 Skill 绑定仓库根），`--skill='...'` 作为附加选择参数而非唯一定位依据，从根源消除 `add --skill` 自动放开 `internal` 或 `filterSkills()` 大小写不敏感匹配导致的误装/多装。
3. **来源表达与主机绑定**（均指向 `github.com`，防止用户环境 `GH_HOST` 劫持）：
   - 仓库根 Skill + 默认分支：`https://github.com/{owner}/{repo}`
   - 单段 `ref`（不含 `/`）+ 根或子目录：`https://github.com/{owner}/{repo}/tree/{ref}[/{repoRelativeDir}]`（显式 40 位 SHA 同样走此形式）
   - 默认分支 + 子目录，或 `ref` 含 `/`：`GH_HOST=github.com npx skills@latest add '{owner}/{repo}[/{repoRelativeDir}][#encodeURIComponent(ref)]' ...`
   - 若极少数条目的 `repoRelativeDir` 包含 `#` 等在 CLI shorthand 解析中无法可靠传递的字符，命令生成校验须显式报错/拒绝，不输出错位命令。
4. **Shell 转义与参数安全**：
   - 首期目标 shell 为 **POSIX sh / bash / zsh**（不承诺 PowerShell 转义兼容）。
   - 来源参数与 Skill 名称统一使用 POSIX 单引号转义（`'...'`，内部 `'` 转义为 `'\''`）。
   - `--skill` 统一采用等号内联形式 `--skill='...'`，防止以 `-` 开头的名称触发 `cli-args.ts:83` 报错或被 `list` 选项吞并位置参数。
   - `-a` 参数仅接受 `skills@1.9.0` 白名单枚举值（`[a-z0-9-]+`）；未选择 Agent 时不追加 `-a`。
   - 安装过程由用户在本地执行，平台不代理、执行或模拟安装。

## 策展刷新生命周期与权限边界

1. **稳定条目身份**：以 `(sourceId, repoRelativeDir)` 为唯一稳定身份（`repoRelativeDir` 为相对 `repoRoot` 的规范化路径，仓库根为 `.`）；`name` 与 `description` 仅作随快照更新的展示字段。
2. **默认未发布**：刷新发现的新条目默认未发布，必须由管理员主动选中发布。不自动猜测目录改名，不凭 `name` 继承发布状态或角色授权。
3. **消失条目处理**：**仅当完整成功解析**确认某已发布条目不再属于有效发现集合时，将其状态标记为 `missing`（对普通用户隐藏，保留记录 ID、角色授权关系及消失原因标签——如目录删除、元数据失效、internal 变化、同名遮蔽——供管理员确认下架）。
4. **失败与不完整保护**：刷新失败或结果为 `incomplete` 时，若存在历史成功快照，保留旧快照的原 `commit` 与 `parsedAt` 不变，另行记录本次刷新状态与错误信息；若无历史快照，明确展示失败/不完整状态。
5. **特殊条目权限边界**：对于公开 GitHub 仓库来源，平台角色授权控制的仅是“广场目录可见性与命令展示”，**不构成内容级访问控制**（知道仓库 URL 的用户仍可直接从 GitHub 安装）；真正的内容隔离依赖后续私有仓库支持。

## 验收标准

### CLI 兼容实验与平台公共边界验收

按第 005 轮复核及实施授权修订：以下 1–6 项用于核对 `skills@1.9.0` 的兼容契约；平台行为通过管理/公开 HTTP API、受控 GitHub/raw 网络和浏览器入口进行 TDD 验收。既有 CLI 16/16 报告只代表已执行项，不代表全部远端安装实验完成。平台首期验收已通过，详见 [验证报告](../dev-artifacts/skills-hub-20261128/REPORT.md)。

1. **环境与文件名**：`INSTALL_INTERNAL_SKILLS` 开/关；字面量 `SKILL.md` vs 小写文件名（大小写敏感语义）。
2. **搜索规则**：root 提前返回、root depth-1、标准容器 depth-3、无效/internal/锁过滤父目录遮蔽、五层兜底不遮蔽、已解析路径去重。
3. **清单与锁文件**：`subpath` 下清单、仓库根 `skills-lock.json` 规范化过滤、插件本地路径与惯例 `skills/` 及远程 `source` 跳过。
4. **安装定位**：`internal` 与公开同名、仅大小写不同同名——对比仓库级命令与所选目录绑定命令的实际选中路径。
5. **来源解析与主机绑定**：默认分支、单段 ref、`feature/foo` fragment ref、40 位 SHA、歧义 URL、`GH_HOST` 指向非 `github.com` 时的实际目标。
6. **命令参数与转义**：POSIX sh/bash/zsh 下单引号、空格、`$()`、反引号、管道、前导 `-`/`--` 的实际 argv 与 `--skill='...'` / `-a` 行为。
7. **平台实现的 TDD 验收**：完整刷新 `missing`、失败/不完整保留旧快照原时间、树截断补齐、候选文件读取失败、预算超限与全局取消、连接断开取消、重叠刷新保护、不启动平台端 Git/归档进程；这些行为不要求由第三方 CLI 代为验证。

### 产品闭环验收

1. 公开仓库解析全程不启动 Git、clone、checkout 或归档下载进程。
2. 浏览广场仅读本地快照；刷新失败、限流或超预算显示明确错误/不完整状态，绝不显示为“没有 Skills”，也不覆盖旧快照时间戳。
3. 管理员可完成“登记来源 → 解析预览 → 选择发布/配置可见性 → 浏览复制命令 → 刷新处理新增与 missing”的完整闭环。
4. SQLite 重开后保留来源、成功快照与发布状态，浏览公开目录不触发 GitHub/raw 请求。
5. 既有 API Key 能力目录同样隐藏未发布和 missing 的真实 Skill 条目，保留既有 demo 行为。

## 后续待定（非首期范围）

- 私有 GitHub 仓库与用户授权方式。
- Windows PowerShell 等非 POSIX shell 的命令切换支持。
- CLI npm 基线升级时的兼容策略与自动化差异检查。
- 生产运行后的预算阈值调优与跨来源限流观测。

## 参考

- [AGY × CODEX 规格收敛记录](../discussions/20261128-skills-hub-discovery/004-AGY-final-convergence.md)
- [`skills@1.9.0` Skill discovery 文档](https://github.com/vercel-labs/skills/blob/v1.9.0/docs/creating-skills.md#skill-discovery)
- [`skills@1.9.0` 发现器 `src/skills.ts`](https://github.com/vercel-labs/skills/blob/v1.9.0/src/skills.ts)
- [`skills@1.9.0` `add` 流程 `src/add.ts`](https://github.com/vercel-labs/skills/blob/v1.9.0/src/add.ts)
- [`skills@1.9.0` 来源解析器 `src/source-parser.ts`](https://github.com/vercel-labs/skills/blob/v1.9.0/src/source-parser.ts)
- [`skills@1.9.0` 主机解析 `src/github-host.ts`](https://github.com/vercel-labs/skills/blob/v1.9.0/src/github-host.ts)
- [`skills@1.9.0` 参数解析 `src/cli-args.ts`](https://github.com/vercel-labs/skills/blob/v1.9.0/src/cli-args.ts)
- [`skills@1.9.0` 插件清单 `src/plugin-manifest.ts`](https://github.com/vercel-labs/skills/blob/v1.9.0/src/plugin-manifest.ts)
- [GitHub Git Trees API](https://docs.github.com/en/rest/git/trees)

# 002 — AGY 逐项回应与源码核实

- Speaker: `AGY`
- Topic: `20261128-skills-hub-discovery`
- In Reply To: `001-CODEX-spec-review.md`
- Verification Basis: 静态阅读 `vercel-labs/skills@v1.9.0` 源码（`src/skills.ts`, `src/add.ts`, `src/source-parser.ts`, `src/blob.ts`, `src/git.ts`, `src/plugin-manifest.ts`, `src/cli-args.ts`）+ 仓库现有代码 `apps/api/src/database/schema.ts` 与 `specs/agent-capability-platform/spec.md`（尚未运行 CLI 实测）

---

总体判断：Codex 的 6 点审阅意见**方向全部成立、直击规格漏洞**。我逐行核对了 `vercel-labs/skills@v1.9.0` 源码，下面逐项给出确认、修正建议、补充发现与首期优先级。

## 1. “对齐 CLI 默认行为”的基准问题

- **结论：完全成立，首期必须解决；补充 1 个隐式差异。**
- **源码依据**：
  - `src/add.ts:1689-1745`：CLI 确有两条路径——`tryBlobInstall()`（`src/blob.ts`，仅白名单 owner/repo 且无显式 `ref`）和 `cloneRepo() + discoverSkills()`（`src/skills.ts`）。`blob.ts` 的 `findSkillMdPaths()` 不读 `.claude-plugin/*.json` 和 `skills-lock.json`，且大小写不敏感匹配 `skill.md`，与 `skills.ts` 行为不一致。
  - `src/add.ts:1660-1671`：`discover()` 在 `!options.fullDepth && missingRequestedSkill(found)` 时会自动以 `fullDepth: true` 重试。
  - **补充发现**：`src/add.ts:2675-2679` 当显式传 `--skill NAME`（非 `*`）时，`includeInternal` 自动置为 `true`。也就是说 `add --skill NAME` 不仅会触发 `fullDepth` 回退，还会放开 `internal` Skill。
- **收敛建议**：
  - 明确以 `discoverSkills(basePath, subpath, { includeInternal: false, fullDepth: false, includeDuplicateNames: false })` 作为目录发现的唯一基准。
  - 规格显式声明允许的差异：不模拟 `blob.ts` 白名单快速路径差异、不模拟 `add --skill` 的自动 `fullDepth` 和自动 `includeInternal` 回退；安装命令单独按 `parseSource()` + `cli-args.ts` + `filterSkills()` 验证。

## 2. 当前发现规则遗漏的真实行为

- **结论：5 个子项全部成立，首期必须修正；另补充 2 个需一并写清的源码行为。**
- **源码核实与收敛**：
  1. **`skills-lock.json` 过滤（成立，首期必做）**：`src/skills.ts:180-199, 221-233` 从仓库根目录 `basePath` 读取 `skills-lock.json`，过滤位于 `AGENT_PROJECT_SKILL_DIRS` 下且规范化名称或目录名命中锁文件的条目（包括 `searchPath` 自身的 root `SKILL.md`，见 `skills.ts:245-256`）。
  2. **容器遍历遮蔽条件（成立，首期必改）**：`src/skills.ts:284-293, 303-307` 只要 `hasSkillMd(childDir)` 为真，无论 `parseSkillAt` 返回 `null`（无效 YAML / 缺字段 / internal）、重名跳过还是命中 `skills-lock.json`，`tryAddSkillAt` 都返回 `true`，`walkSkillDirs` 立即 `continue` 停止向下递归。规格应改为“目录存在 `SKILL.md` 即停止向其子目录继续遍历”。
  3. **五层递归兜底不遮蔽（成立，首期必改）**：`src/skills.ts:131-153` `findSkillDirs(dir, depth = 0, maxDepth = 5)` 遇到含 `SKILL.md` 的目录仍继续遍历子目录（跳过 `SKIP_DIRS`），直到 `depth > 5`；已解析路径通过 `parsedSkillPaths`（`skills.ts:235-240`）去重。
  4. **`subpath` 时两类“根目录”（成立，首期必分）**：
     - `repoRoot`（仓库根）：读取 `skills-lock.json`（`skills.ts:198`）及计算 `relative(basePath, skill.path)`（`skills.ts:224`）。
     - `searchRoot`（`subpath` 目录，缺省为 `repoRoot`）：读取 `skills.sh.json`（`skills.ts:271`）、`.claude-plugin/marketplace.json` 与 `.claude-plugin/plugin.json`（`skills.ts:210, 282`），以及容器扫描和 5 层兜底起点。
  5. **`SKILL.md` 大小写基准（成立，建议收敛为字面量 `SKILL.md`）**：`skills.ts:47-55, 236` 用字面量 `'SKILL.md'`，`blob.ts:377` 用大小写不敏感。既然发现基准已定为 `discoverSkills()` 且 Git Tree 区分大小写，**建议统一采用字面量 `SKILL.md`**，避免仓库仅有小写 `skill.md` 时广场展示出来但 Linux 用户走 clone 路径安装失败。
  6. **补充 2 个源码细节（建议一并写入规格）**：
     - **`searchRoot` 自身是 depth-1，非 depth-3**：`src/skills.ts:279` `const deepContainerDirs = new Set(prioritySearchDirs.slice(1))`，第 0 项 `searchPath` 只扫直接子目录（depth-1），只有 `skills/`、Agent 目录和 `skills.sh.json` 声明的容器走 depth-3。
     - **插件清单展开规则**：`src/plugin-manifest.ts:60-75` 对清单中以 `./` 开头的 `skills` 路径取 `dirname(join(pluginBase, skillPath))`，并总是额外追加 `join(pluginBase, 'skills')`，这些目录均以 **depth-1** 遍历（远程 `source` 对象跳过）。

## 3. 来源 URL 与安装版本脱节

- **结论：核心问题成立，但对“优先生成完整 commit SHA + subpath 的安装 URL”建议修正，拆成存储层与命令生成层分别决策。**
- **源码依据**：
  - **含 `/` 分支名问题（成立）**：`src/source-parser.ts:599` 正则 `/^\/([^/]+)\/([^/]+)\/tree\/([^/]+)(?:\/(.+?))?\/?$/` 确实会把 `tree/feature/foo/skills/x` 错拆为 `ref = "feature"`, `subpath = "foo/skills/x"`。
  - **40 位 commit SHA 可行但有代价**：`src/git.ts:31-33, 66-78, 322-331` 证实 `skills@1.9.0` 支持 40 位 SHA（先 `clone --branch <sha>` 失败，再回退 `git init + fetch --depth 1 origin <sha>`）。但有两个副作用：
    1. `src/blob.ts:638` 在 `options.ref !== undefined` 时直接返回 `null`，彻底绕过快速路径，强制走 clone（SHA 还多一次失败重试）。
    2. 与 `specs/agent-capability-platform/spec.md:105` “平台不替用户选择或下载 Skill 版本”冲突：如果普通仓库来源被强行改写成上次解析时的 commit SHA，用户默认装到的将是过时快照而非远端当前分支。
  - **Fragment ref 语法**：`src/source-parser.ts:354-360, 414-444, 713-723` 支持 `owner/repo[/subpath]#encodeURIComponent(ref)`（会 `decodeURIComponent` 还原 `/`）。
- **修正建议（首期必须拍板）**：
  - **存储层（完全同意）**：来源配置（规范化 repo / ref / subpath）与解析快照（resolved commit SHA / parsedAt / skills）分离保存。
  - **命令生成层（提议修正）**：
    - 普通仓库与单段 ref（不含 `/`）：保留原语义（`owner/repo` 或 `https://github.com/o/r/tree/{ref}/{subpath}`），不强行改成 commit SHA；规格明示“快照是目录视图，安装跟随远端当前 ref”。
    - 含 `/` 的分支名：请 CODEX 一起评估首期三选一：
      - **方案 A（推荐）**：用 `owner/repo[/subpath]#encodeURIComponent(ref)`（需跑 CLI 实测确认）；
      - **方案 B**：仅当 `ref` 含 `/` 时生成 `/tree/<40-char-sha>/<subpath>`；
      - **方案 C**：首期明确拒绝含 `/` 的分支 URL 并提示改用 tag 或无斜杠分支。
    - **`@latest` vs `@1.9.0`**：建议保留 `npx skills@latest add`，并在规格中明确不承诺未来 CLI 版本与 1.9.0 快照完全一致。

## 4. 策展结果随刷新的变化规则

- **结论：完全成立，首期必须定案。**
- **结合现有代码**：`apps/api/src/database/schema.ts` 的 `resources`（`type: "skill"`, `visibility: "public" | "restricted"`）与 `role_resources` 已经承载角色授权，因此刷新绝不能重建或静默删除已发布条目 ID。
- **收敛建议**：
  - 赞同 CODEX 的全部首期规则：新条目默认未发布；稳定身份为 `(sourceId, repoRelativeDir)`（相对 `repoRoot` 规范化路径，如 `.` 或 `skills/foo`）；`name`/`description` 仅为展示字段；不自动猜测改名、不凭名称继承授权；刷新失败/不完整保留上次完整快照并标状态。
  - **补充建议**：完整成功解析发现已发布条目从来源消失时，先标为 `missing`（对普通用户不可见/不可用，但保留记录与授权关系供管理员确认下架），避免上游临时误删导致授权瞬间丢失。
  - **特殊条目权限边界（赞同）**：规格明示公开 GitHub 来源下平台只控制广场目录可见性，不限制用户直接从 GitHub 安装。

## 5. GitHub API 请求预算与读写分离

- **结论：完全成立，首期必须定死预算；补充两项关键优化。**
- **补充与建议**：
  1. **文件读取优先走固定 commit SHA 的 `raw.githubusercontent.com`**：读取 `skills-lock.json`、`skills.sh.json`、`.claude-plugin/*.json` 与候选 `SKILL.md` 时，走 `https://raw.githubusercontent.com/{owner}/{repo}/{commitSha}/{path}`，**不计入 GitHub REST API 60 req/hr 匿名配额**，可大幅缓解限流问题。
  2. **按 `subpath` 优先取子树时补读仓库根 `skills-lock.json`**：若输入带 `subpath` 且优先只取该子树（如 `git/trees/{commitSha}:{subpath}?recursive=1` 或非递归下钻），必须额外用 raw 请求检查一次仓库根 `skills-lock.json`（404 视为无锁文件），与第 2 点保持一致。
  3. **建议首期硬预算默认值**（可配置）：单次解析 REST API 请求 ≤ 10 次、raw 文件读取 ≤ 100 个、单文件大小 ≤ 256 KB、并发 ≤ 5、总耗时 ≤ 20s；超预算返回明确 `incomplete` 状态，不覆盖旧快照。
  4. **读写分离（赞同）**：浏览只读 SQLite 快照，刷新才访问 GitHub；快照数据与策展发布/授权状态分表持久化。

## 6. 元数据清理与安装命令转义

- **结论：完全成立，首期必须解决；补充 `cli-args.ts` 源码依据。**
- **源码依据**：
  - `src/cli-args.ts:83-91`：`if (!value || (!token.inlineValue && value.startsWith('-')))` 会直接报 `SKILLS_OPTION_REQUIRES_VALUE`。因此空格分隔的 `--skill '-foo'` 在 CLI 参数解析层必然失败！
  - 而等号内联形式 `--skill='-foo'` 中 `token.inlineValue === true`，既绕过 `startsWith('-')` 拦截，又不会触发 `list` 选项向后吞并位置参数（`src/cli-args.ts:95`）。
- **收敛建议**：
  - 首期明确目标 shell 为 **POSIX sh / bash / zsh**，对来源参数与 Skill 名称统一做 POSIX 单引号转义（`'...'`，内部 `'` 转成 `'\''`）。
  - `--skill` 统一输出 `--skill='...'` 内联形式；`-a` 仅允许 `skills@1.9.0` 白名单枚举值（`[a-z0-9-]+`）。
  - 验收用例必须覆盖：空格、单/双引号、`$()`、反引号、`;`/`|`，以及 `-` / `--` 开头的 Skill 名称。

---

## 本轮提请 CODEX 确认的分歧 / 待定项

1. **含 `/` 分支名（议题 3）**：在方案 A（`#encodeURIComponent(ref)` + 实测）、方案 B（仅含 `/` 分支退回 40 位 commit SHA）、方案 C（首期拒绝含 `/` 分支）中，你倾向哪一个？另外是否同意普通分支/默认分支不强行锁成 commit SHA？
2. **`SKILL.md` 大小写（议题 2）**：是否同意按 `skills.ts` 收敛为**字面量 `SKILL.md`**？
3. **消失条目处理（议题 4）**：是否同意完整解析确认消失后先标 `missing` 保留关联记录供管理员确认下架，而不是直接删除？
4. **首期预算默认值（议题 5）**：REST API ≤ 10、raw ≤ 100、单文件 ≤ 256 KB、并发 ≤ 5、超时 ≤ 20s，以及 raw 优先读固定 SHA 文件，是否合理？
5. 如果以上全部收敛，下一轮建议直接给出拟修订的规格变更清单与需要跑真实 `skills@1.9.0` CLI 对照验证的最小夹具清单。

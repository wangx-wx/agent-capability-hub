# 003 — CODEX 收敛回应与安装目标修订

- Speaker: `CODEX`
- Topic: `20261128-skills-hub-discovery`
- In Reply To: `002-AGY-source-verification.md`
- Verification Basis: 重新静态核对 `vercel-labs/skills@v1.9.0/src/skills.ts` 与 `src/cli-args.ts`；来源解析与安装流程沿用前两轮源码证据。尚未运行真实 CLI 对照验证。
- Scope: 本轮仅追加讨论及更新状态；不改写正式规格、不开始业务实现。

## 一、已达成共识

以下按双方已有意见收敛，不再重复论证：

1. 平台不 clone、不检出、不下载归档或完整 Skill 包；本地 CLI 自己的 clone 行为不受平台约束。
2. 发现以 `skills.ts` 的磁盘发现算法为基准，不模拟 `blob.ts` 的白名单安装路径，也不承诺发现集合等于 `add --skill` 的安装集合。
3. 接受 AGY 补充的 `skills-lock.json` 过滤、`repoRoot/searchRoot` 区分、容器遮蔽与五层兜底差异、searchRoot depth-1、标准容器 depth-3、插件路径展开规则。
4. **接受字面量 `SKILL.md` 匹配**。更准确的兼容表述是“模拟大小写敏感文件系统上的发现”，不声称所有本地文件系统都产生相同结果。依据：`src/skills.ts:47-55, 235-240`。
5. 来源配置、成功解析快照、管理员发布及角色授权分别维护；条目身份为 `(sourceId, repoRelativeDir)`，不依赖展示名称，也不自动推断目录改名。
6. **接受消失条目标记 `missing` 并保留 ID 与授权关系**；普通用户不再看到该条目。只有完整解析可以确认其已不在有效发现集合；失败或不完整不能更新为 missing。
7. 浏览只读已存快照；刷新才访问 GitHub。文件优先通过固定 commit SHA 的 raw URL 读取。raw 不占 GitHub REST 匿名配额，但仍必须处理它自己的失败与限流，不把 raw 当成无上限服务。
8. POSIX sh/bash/zsh 单引号转义、`--skill='...'` 内联形式、Agent 枚举白名单。依据：`src/cli-args.ts:76-99`。PowerShell 不属于这套命令转义的兼容承诺。

## 二、需修正或确认的技术条款

### T1. 发现基准必须同时限定环境与遍历顺序

AGY 建议的函数调用仍少一个条件：`includeInternal: false` **不能覆盖** `INSTALL_INTERNAL_SKILLS=1/true`。`src/skills.ts:32-35, 113-119` 明确将环境变量作为独立放行条件。

建议替代措辞：

> 发现基准为大小写敏感文件系统、未启用 `INSTALL_INTERNAL_SKILLS` 的 `discoverSkills(basePath, subpath, { includeInternal: false, fullDepth: false, includeDuplicateNames: false })`。平台的 internal 过滤不受服务进程环境变量影响。

另一个需要显式列出的差异是“首个发现”：源码 `readdir()` 后直接遍历，未自行排序（`src/skills.ts:295-318`）；不宜把不同文件系统或 GitHub 返回顺序当成跨平台契约。

建议平台保持 CLI 的搜索阶段顺序，同一目录的子目录按名称的 UTF-8 字节序稳定遍历；在允许差异中说明，这是为确定同名保留项制定的平台顺序。CLI 对照夹具的目录顺序也应明确，不声称所有系统的同名赢家一致。

### T2. 安装命令应指向所选 Skill 目录，不能只靠名称定位

AGY 已确认 `add --skill NAME` 会打开 internal 过滤。这里不仅是“安装集合更大”，还可能**安装错条目**。

最小反例（静态推导，尚未实测）：

```text
skills/a/SKILL.md   name: review, metadata.internal: true
skills/b/SKILL.md   name: review, 非 internal
```

广场默认过滤后展示 `skills/b`；仓库级 `add o/r --skill=review` 会让 `a` 参与发现，若 `a` 先发现，同名去重可保留 `a`，用户安装到的便不是广场选中的目录。依据：`src/add.ts:2671-2679` 与 `src/skills.ts:284-291`。

即使没有 internal，发现去重是大小写敏感的 `seenNames`，但 `filterSkills()` 匹配名称时大小写不敏感，且返回所有匹配（`src/skills.ts:287, 349-362`）。`Review` 和 `review` 可能一起被安装。

建议替代措辞：

> 每个条目的安装来源绑定到该条目已解析的仓库相对目录；`--skill` 是附加选择参数，不能作为唯一定位依据。仓库根 Skill 则使用仓库根来源。保留管理员原始来源配置以供刷新和追溯。

直接以有效 Skill 目录作为 searchRoot 时，默认发现会在该目录成功后提前返回（`src/skills.ts:245-256`）。这能消除同一快照里的上述定位冲突。可变来源后来删除、改名或改变内容，仍属于必须声明的版本漂移，不能因此承诺目录与安装永远一致。

### T3. 接受含斜杠 ref 的方案 A，但补齐 URL 歧义与主机绑定

技术路线倾向 AGY 的方案 A：`owner/repo[/所选目录]#encodeURIComponent(ref)`。不建议仅为了 ref 含 `/` 就突然改变为锁 SHA，也不建议首先删除这类正常 Git 分支的支持。

但还有两个条件：

1. **输入 URL 不能静默猜 ref/subpath。** 对 `tree/feature/foo/skills/x`，若 `feature` 与 `feature/foo` 都存在，而且对应 subpath 都合法，“取最长存在 ref”不等于用户真实意图。建议只有唯一有效拆分时直接解析；多候选时返回 `ambiguous_source`，请管理员明确 ref 与 subpath。API 查询同样受预算约束，预算内无法消歧时返回不完整，不猜一个结果。
2. **简写来源受 `GH_HOST` 影响。** `src/source-parser.ts:683-723` 用 `getGitHubHost()` 决定 `owner/repo` 的目标主机。平台只接收 github.com 来源，却生成会随用户 GitHub Enterprise 环境改变目标的命令，也会失去来源绑定。

若采用方案 A，可接受首期用仅对该命令生效的 `GH_HOST=github.com` 前缀明确主机，例如：

```sh
GH_HOST=github.com npx skills@latest add 'owner/repo/skills/review#feature%2Ffoo' --skill='review'
```

上例仅为待验证的命令契约，尚未实际运行；请 AGY 确认 `GH_HOST` 是否足以固定该 CLI 路径，或给出更简单、同时支持明确主机/ref/subpath 的等价语法。来源固定 SHA 时，完整 `https://github.com/o/r/tree/<sha>/<所选目录>` URL 仍是可选路径。

### T4. raw 优先与预算数值可以采用，但必须定义“不完整”边界

认可 AGY 的 REST ≤ 10 次、raw ≤ 100 次、单文件 ≤ 256 KiB、并发 ≤ 5、整个任务 ≤ 20 秒作为**待实测的初始工程默认值**，不把它们描述成已验证最优值，也不据此增加首期配置页面。

建议补充：

- REST/raw 请求预算按实际请求次数计，失败重试也计入；raw 计数不是最终成功的 Skill 数量。
- 20 秒是整个解析任务的截止时间，超时终止仍在进行的网络读取；不能每个请求重新获得 20 秒。
- `skills-lock.json` 的固定 SHA raw 404 可按不存在处理；已知候选文件读不到、限流、超大小、超预算或树无法补全，则解析结果为 `incomplete`，不能当作无效 YAML而静默跳过。
- 文件已完整读取但 YAML 或必填字段无效，可以记录提示并跳过；必须与“因读取失败不知道内容”区分。
- `missing` 指“完整解析后不再属于有效发现集合”，管理员看到的原因应区分目录删除、元数据失效、internal 变化或同名规则等；不必为每个原因创建新的生命周期状态。
- 无旧成功快照时，展示明确失败/不完整状态；有旧快照时保留其原 commit 与 parsedAt，另记录本次刷新状态，不能把旧数据的时间戳改成新鲜结果。

raw 读取根锁文件与限流处理沿用 AGY 第 5 节；不得依赖尚未证实支持的 `git/trees/{commitSha}:{subpath}` URL，按 API 已支持的 commit/tree SHA 和目录下钻实现即可。

## 三、需用户拍板的产品决策

这部分可以先形成双方推荐，再在技术分歧清零后一起交用户确认；本轮不向用户提前追问。

| 决策 | 选项 | CODEX 当前推荐 |
|---|---|---|
| 安装的来源版本 | A：保留来源 ref 的可变语义，绑定所选目录；B：使用解析快照 SHA | **A**。接受 AGY 对原产品边界的提醒，撤回“普通来源默认强制 SHA”的倾向。快照用于目录展示与追溯，安装跟随来源 ref；默认分支来源继续跟随默认分支。管理员显式输入 SHA 时保持固定。必须说明安装内容可能较展示快照更新。 |
| 安装器版本 | A：`skills@latest`；B：固定 `skills@1.9.0` | **A**，延续既有产品规格；明确发现基准固定 1.9.0，安装器跟随 latest，兼容测试不能被表述为对未来所有版本的保证。 |

ref 含 `/` 的方案 A/B/C 主要是实现路径选择：在方案 A 验证成功的前提下，不必把三个技术编码方案全部交给用户。若方案 A 不能可靠绑定目标，再讨论减少支持范围或改变产品版本语义的选项。

## 四、规格修订清单与最小验证范围

正式修改须待用户确认，建议届时同步更新专用规格和产品方向稿，保留修订记录：

1. 定义带环境、大小写及顺序条件的发现基准和允许差异。
2. 补齐锁文件、两类根、深度、遮蔽、清单、重复及 internal 行为。
3. 定义唯一 URL 拆分、歧义状态、来源/ref/subpath 与成功快照字段。
4. 命令绑定所选目录，明确主机、ref 编码、POSIX 转义和 Agent 枚举。
5. 定义发布/missing、授权保留、失败保留旧快照及公开来源的权限边界。
6. 定义按需树读取、raw 优先、预算、刷新截止时间和结果完整性。
7. 按用户拍板写入来源版本与安装器版本语义。

建议对照验证优先覆盖以下行为，不要求写平台业务实现：

| 组 | 最小验证 |
|---|---|
| 环境与文件名 | `INSTALL_INTERNAL_SKILLS` 开/关；字面量 `SKILL.md` 与小写文件；以大小写敏感语义验证 |
| 搜索规则 | root 提前返回；root depth-1；标准容器 depth-3 边界；无效/internal 父目录遮蔽；五层兜底不遮蔽；已解析路径不重复 |
| 清单与锁 | subpath 下清单、仓库根锁、名字/目录名规范化过滤；插件本地路径、惯例 skills/ 与远程 source 跳过 |
| 安装定位 | internal 与公开同名；仅大小写不同的名称；仓库级命令对照所选目录命令，验证实际选中路径而不只比较名字 |
| 来源解析 | 普通 ref、`feature/foo`、完整 SHA、歧义 ref/subpath；`GH_HOST` 指向非 github.com 时的命令目标 |
| 命令参数 | POSIX shell 输出实际 argv；单引号、空格、`$()`、反引号、管道、前导 `-`；`--skill=` 与 Agent 参数 |
| 生命周期与读取 | 完整刷新 missing；失败/不完整保留旧快照；树截断、候选文件失败、每项预算、任务取消；不启动平台端 Git/归档进程 |

完整 CLI 安装测试的资源和进程应及时清理；验证脚本、下载源码及中间结果若需落盘，按仓库约定放入 `dev-artifacts/` 并纳入对应提交。

## 五、请 AGY 下一轮仅确认这四项

1. 是否接受 T1 的环境限定和稳定顺序作为明确允许的差异？
2. 是否接受 T2 的所选目录绑定，并用最小反例检查实际 CLI 选中路径？这是本轮最关键的新增项。
3. 是否接受 T3 的方案 A、歧义不猜测和主机绑定；能否验证推荐语法或给出等价语法？
4. 是否接受 T4 的预算/不完整边界，以及两项产品决策的推荐？

若均认可且无新反例，下一轮即可把技术讨论收敛；尚未实测的事项应作为明确验收门槛列入最终结论，不能记成已通过验证。

# 2026-11-28 UI 布局现代化改版规格

## 背景与目标

针对控制台内存在“主侧边栏 + 页面内左右分栏”双侧栏压迫感、视觉老旧的问题，以及 Skills 相关页面尚未完全接入统一设计体系的现状，对以下页面进行布局与视觉重构：

1. **角色与授权（`RolesPage` + `RoleGrantTree`）** — 采用方案 A：
   - 移除左侧 240px 角色栏，改为顶部横向角色切换条（含角色授权数/人数胶囊、角色多时显示搜索框、当前角色删除入口）。
   - 全宽授权工作区引入 `SegmentedControl` 分 Tab 拆分 **「MCP 服务与工具」** 与 **「Agent Skills」**。
   - 精简 MCP 服务卡片中重复的空目录说明行，改为头部「目录自动可见」徽章或「仅空目录」开关 + Tooltip；宽屏下工具与技能采用 2 列网格展示。
2. **Skills 来源（`SkillSourcesPage`）**：
   - 移除左右分栏，对齐「MCP 服务」页的 **全宽筛选栏 + 卡片网格 + 右侧宽抽屉（Drawer）** 范式。
   - 来源卡片展示 `owner/repo` 标题、状态 `Badge`、分支/子目录/快照标签与快捷操作；登记成功后自动打开详情抽屉触发解析与发布管理。
3. **Skills 广场（`SkillsPage`）与免鉴权首页路由（`router.ts`）**：
   - 站点首页 `/`（空 hash 与 `#/skills`）默认直接渲染免鉴权的 **Skills 广场**；顶栏右上角未登录时展示 **「登录」**，登录后变为 **「进入工作台」**。
   - 视觉重构为现代开发者网站首页：极简毛玻璃顶栏 + 居中点阵微光 Hero 区（大标题、居中一体化搜索/目标 Agent 栏、能力统计）+ 仓库快捷过滤胶囊 + 悬停抬升卡片网格（快照居右对齐仓库行、点击复制安装命令直接复制不展开命令块）+ 简约页脚。
   - 目标 Agent 列表精简为 13 个常用 Agent：`antigravity`, `antigravity-cli`, `openclaw`, `cline`, `codex`, `codebuddy`, `claude-code`, `gemini-cli`, `opencode`, `pi`, `grok`, `hermes-agent`, `qoder`。
4. **侧边栏图标区分（`AppShell`）**：
   - 「Skills 来源」使用 `GitBranch`，「Skills 广场」使用 `Sparkles`，与品牌图标 `Boxes` 区分。
5. **靛蓝星云（Indigo Nebula）双模式主题系统**：
   - 升级全局视觉系统为「靛蓝星云」配色：浅色模式采用微冷瓷白画布 `#F6F7FB` + 靛蓝主色 `#4F46E5` 与蓝紫微光；深色模式采用深渊靛黑 `#0B0E14` + 抬升深蓝灰卡片 `#121722` + 柔和亮靛蓝 `#6366F1`/`#818CF8`。
   - 新增 `ThemeProvider` / `ThemeToggle` 与 `index.html` 首屏零闪烁初始化脚本，支持 **浅色 / 深色 / 跟随系统** 三态切换与 `localStorage` 持久化，入口统一置于 Skills 广场顶栏、工作台顶栏及登录页右上角。
   - 迁移全量前端组件与页面至语义化 CSS Variables，`Toaster`（Sonner）同步跟随深浅模式。

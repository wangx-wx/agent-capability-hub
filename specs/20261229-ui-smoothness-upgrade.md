# UI 交互平滑度与工作台质感升级规格

- **日期**：2026-12-29
- **分支**：`dev_ui_smoothness_261229`
- **参考对象**：`supermux` workbench（同为 React + Tailwind CSS v4 + Radix UI + Lucide + Sonner 技术栈）

## 背景与目标

当前控制台界面切换与浮层交互缺乏连续过渡，主要表现为：
1. 路由页面切换瞬间硬切，无入场过渡。
2. `DropdownMenu` / `Select` / `Tooltip` 无进出场动画；`Drawer` / `Modal` 仅有入场、无退场动画。
3. 侧边栏折叠时直接条件卸载文案，导致宽度过渡期间出现明显跳变。
4. 工作区外壳采用硬实线拼接，缺乏浮动面板与氛围画布的层次呼吸感。
5. 概览页与高频控件（卡片、选择器、分段开关）缺乏统一的缓动曲线与细腻微交互。

在不引入重型动画依赖（保持纯 CSS + Radix `data-state` / `data-side` 机制）、不破坏现有 E2E 定位器与 `prefers-reduced-motion` 无障碍降级的前提下，分三阶段完成全面平滑升级。

## 分阶段实施方案

### 阶段一：动效基础设施与浮层双向动画
- 在 `apps/web/src/styles/theme.css` 定义统一缓动与时长 token（`--ease-standard`、`--ease-in-out-smooth`、`--duration-page`、`--duration-sheet-open/close` 等）。
- 新增 `.ach-page-in` 路由入场动画（`4px` 微幅上浮 + 淡入，`250ms`）。
- 补全 Radix Overlay、Modal、Drawer（非对称开关时长）、Popover/Dropdown/Select（基于 `transform-origin` 与 `data-side` 的方向性缩放淡入淡出）及 Tooltip 的双向进出场动画。
- 为 `Select` 触发器补全过渡与展开箭头 `180°` 平滑旋转。

### 阶段二：Inset 浮动磨砂外壳与侧栏微交互
- 在 `theme.css` 中新增 `.ach-workspace-canvas`（亮/暗双主题适配的柔和氛围底色与极淡径向光晕）。
- 重构 `AppShell.tsx` 为 Inset 浮动工作区：左侧边栏透明融入画布，主内容区在桌面端以圆角、轻阴影、磨砂半透边框呈现，同时保持 `aside` 宽度 `232px` / `72px`、底部 `.border-t` 及全部按钮无障碍属性兼容。
- 消除侧边栏折叠时的内容跳变：改用平滑宽度/透明度过渡替代生硬卸载，并增加导航项悬停微箭头与选中态柔和阴影过渡。

### 阶段三：概览页与高频卡片交互质感打磨
- 统一 `ServiceCard`、`OverviewPage`、`UsageCard`、`SegmentedControl`、`Input` 的表面边框、悬停微浮/光感反馈与过渡曲线。
- 增强 `OverviewPage` 的 Bento 卡片层次感（柔和状态微光、清晰的图标容器与可点击反馈）。

## 验证标准
- `pnpm --filter @ach/web typecheck` 与 `pnpm --filter @ach/web build` 通过。
- 既有 Playwright E2E 套件（含 `sidebar-collapse-console.spec.ts`、`ui-layout-refresh-console.spec.ts`、`ui-polish-console.spec.ts` 等）通过。
- 新增交互平滑度专项 E2E 测试，并在浏览器中完成亮/暗主题与桌面/移动端实测验收。

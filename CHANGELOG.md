# Changelog

本文件记录 **Agent Capability Hub** 的重要变更，格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 规范。

## [Unreleased]

### Added
- **本机多 Agent 协作工作台**：支持 Codex、Claude Code、Antigravity CLI、Pi 在同一本地项目目录中通过 `@成员` 接力协作，提供 Team Roster Bar 双视角切换、按需任务详情抽屉、角色预设与完整 Prompt 预览、工作区外原生权限审批卡片、单 Agent 原生会话只读解析（含图片渲染），以及一键复制时间线长图与 Markdown 导出；支持通过 `.env` 中的 `AGENT_COLLABORATION_ENABLED` 按需开关（关闭后不加载前后端协作资源）。
- **双数据库支持**：通过 Kysely 支持 SQLite（零配置默认）与 PostgreSQL。
- **Agent Skills 广场**：免登录浏览公开 Skills、按仓库/关键词筛选、适配 13+ 主流 Agent 的 `npx skills` 安装命令一键复制，以及 GitHub 来源发现与公私两级可见性管理。
- **统一 MCP & REST 工具网关**：支持原生 MCP（Streamable HTTP / SSE）差异同步，以及手工定义、OpenAPI 文档与 cURL 导入映射为标准 MCP 工具并在线试调用。
- **细粒度 RBAC 与审计分析**：支持多用户、多 API Key 生命周期管理、按服务/工具/受限 Skills 授权及 `/mcp` 调用趋势与明细审计。
- **开源工程配置**：新增 GitHub Actions CI 工作流、Dependabot 自动依赖更新、`.editorconfig`、`.node-version` 与中英文项目文档同步。
- **前后端分离部署配置**：新增 `MCP_PUBLIC_ORIGIN`、`CORS_ALLOWED_ORIGINS`、`SESSION_COOKIE_SAME_SITE`（后端）及 `VITE_API_BASE_URL`、`VITE_MCP_BASE_URL`、`VITE_BASE_PATH`（前端），支持 GitHub Pages 等静态托管对接独立后端域名。

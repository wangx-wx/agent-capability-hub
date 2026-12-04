# Security Policy

## 报告安全漏洞

如果你在 **Agent Capability Hub** 中发现安全漏洞，请**不要**直接通过公开 Issue 披露细节。

请通过以下方式私密反馈：

- 使用本仓库 GitHub 页面 **Security → Advisories → Report a vulnerability** 提交私密安全报告。

我们将在收到报告后尽快确认影响范围、评估修复方案，并在发布修复版本后向报告者致谢。

## 自托管部署安全建议

Agent Capability Hub 设计为单实例自托管能力中台，部署时请注意以下安全边界：

1. **凭据与数据库保护**：API Key、下游 MCP/REST 静态凭据等保存在所选数据库中（默认本地 SQLite，可选 PostgreSQL）。使用 SQLite 时请确保 `data/` 目录及数据库备份具备严格的文件系统权限，并避免将其暴露在公网静态目录下；使用 PostgreSQL 时请遵循最小权限原则、启用加密连接并妥善保护备份。
2. **管理员强密码**：在 `.env` 中配置足够强度的 `ADMIN_PASSWORD`，切勿在生产环境使用示例默认密码。
3. **反向代理与 HTTPS**：生产环境请通过 Nginx / Caddy 等反向代理对外提供 HTTPS，并同源代理 `/api` 与 `/mcp`，同时在 `.env` 中正确配置 `MCP_ALLOWED_ORIGINS`。
4. **Skills 来源边界**：Skills 广场仅解析公开 GitHub 仓库的元数据，平台不 clone 仓库或代为执行安装命令；用户复制安装命令后在本机执行，请在执行前确认来源仓库可信。

5. **本机 Agent 工作台**：首页 Agent 协作无需登录，其匿名 API 限制本机连接和本机页面来源。使用 `localhost` 或 `127.0.0.1` 访问；平台与浏览器同机运行，CLI 使用后端账号的原生登录和工作区权限。

export type McpClientTab = "claude" | "codex" | "http";

export const MCP_CLIENT_OPTIONS: Array<{ value: McpClientTab; label: string }> = [
  { value: "claude", label: "Claude Code" },
  { value: "codex", label: "Codex" },
  { value: "http", label: "通用 HTTP" },
];

export function buildMcpClientSnippet(
  client: McpClientTab,
  endpoint: string,
  serverName = "agent-hub",
): string {
  if (client === "claude") {
    return `# CLI 快速添加（local 范围）\nclaude mcp add --transport http --scope local ${serverName} ${endpoint} \\\n  --header "Authorization: Bearer <platform-api-key>"\n\n# 或写入项目 .mcp.json（通过环境变量引用密钥）\n${JSON.stringify(
      {
        mcpServers: {
          [serverName]: {
            type: "http",
            url: endpoint,
            headers: { Authorization: "Bearer ${ACH_API_KEY}" },
          },
        },
      },
      null,
      2,
    )}`;
  }

  if (client === "codex") {
    return `# CLI 快速添加\ncodex mcp add ${serverName} --url ${endpoint} --bearer-token-env-var ACH_API_KEY\n\n# 或写入 .codex/config.toml\n[mcp_servers.${serverName}]\nurl = "${endpoint}"\nbearer_token_env_var = "ACH_API_KEY"\ntool_timeout_sec = 70`;
  }

  return `# Streamable HTTP 网关端点\nPOST ${endpoint}\nAuthorization: Bearer <platform-api-key>\nContent-Type: application/json\nAccept: application/json, text/event-stream`;
}

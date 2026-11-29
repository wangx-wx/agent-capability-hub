# 本地 Agent 协作验证记录

## 原生接口探测

使用 `node dev-artifacts/agent-collab-20261129/probe-native.mjs`，在专用目录和新会话中发送两次无工具任务：记住标记，再复述标记。仅保存可见输出及协议事件名称，不读取供应商凭证。

- Codex CLI 0.172.0：真实连续两轮通过，返回 ACK 和 ORCHID-729。
- Claude Code 2.1.325：原生进程启动，但供应商返回 rate_limit，90 秒预算内未完成回合。
- Antigravity CLI（agy）：ACP initialize 成功，session/new 返回 Authentication required。尚未完成真实模型回合，需要本机 CLI 登录。
- Pi 1.5.2：真实连续两轮通过，返回 ACK 和 ORCHID-729。以 agent_settled 判断完成，不将 agent_end 当成最终空闲。

原始摘要见 native-probe.json。探测结束后子进程均已退出；Pi 的专用会话记录保存在本目录内。真实限流与认证失败不计为完整验收通过。

## TDD 记录

编号文本记录工作区及四种原生进程接口的红→绿过程。正式外部进程夹具位于 apps/api/test/fixtures/agent-process.mjs，不 mock 平台内部协作者。

已覆盖连续会话、UTF-8 分片及 Unicode 行分隔符、异常退出不发布半段输出、关闭正在执行的会话、迟到的旧 Codex 回合完成事件。

本文随实施进度补充最终验证结果。

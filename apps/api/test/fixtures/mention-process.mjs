import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

let buffer = "";
let sessionId = randomUUID();
let turnCount = 0;
let pendingAgyPromptId = null;
const kind = process.argv[2] || "codex";
const scenario = process.argv[3] || "single";
const seenPrompts = [];
const appendPromptIdx = process.argv.indexOf("--append-system-prompt");
let systemPrompt = appendPromptIdx >= 0 ? process.argv[appendPromptIdx + 1] : null;

const emit = (message) => process.stdout.write(JSON.stringify(message) + "\n");

const buildReply = (prompt) => {
  turnCount += 1;
  seenPrompts.push(prompt);
  writeFileSync(`.mention-seen-${kind}.json`, JSON.stringify({ turnCount, seenPrompts, systemPrompt }, null, 2));

  if (scenario === "single") {
    return `单人完成：已收到任务（turn ${turnCount}）`;
  }
  if (scenario === "leader-relay") {
    if (kind === "codex") {
      return turnCount === 1 ? "我先拆一下，请 @pi 实现动画模块。" : "汇总完成：已确认 Pi 的实现结果。";
    }
    if (kind === "pi") {
      return "Pi 已完成动画模块实现。";
    }
  }
  if (scenario === "direct-stop") {
    if (kind === "codex") return "交给你了 @pi，直接做完就行。";
    if (kind === "pi") return "Pi 已独立收尾完成，无需再转交。";
  }
  if (scenario === "team-v1-chain") {
    if (kind === "claude") return "设计完成。工作背景：认证重构。具体任务：请 @codex 实现 JWT 刷新逻辑。已有成果：接口草案。参考资料：auth.ts。验收标准：单测全绿。";
    if (kind === "codex") return "Codex 已完成核心实现。具体任务：请 @pi 补充回归测试。验收标准：覆盖过期与并发场景。";
    if (kind === "pi") return "测试已全部通过，@antigravity（群外成员测试）不应被唤醒。";
  }
  if (scenario === "claude-only") {
    if (kind === "claude") return "Claude 已独立处理完毕，无需邀请他人。";
    return `UNEXPECTED-${kind}`;
  }
  if (scenario === "group-relay") {
    if (kind === "codex" && turnCount === 1) return "Codex 第一步完成，请 @pi 实现动画模块。";
    if (kind === "pi") return "Pi 动画模块已完成，请 @claude 补齐接口校验。";
    if (kind === "claude") return "Claude 接口校验已完成，请 @codex 最终汇总。";
    if (kind === "codex") return "Codex 最终汇总完成。";
  }
  if (scenario === "multi-mention") {
    if (kind === "codex" && turnCount === 1) return "请 @pi 先做前端，再请 @claude 补文档。";
    if (kind === "codex") return "全部汇总完成。";
    if (kind === "pi") return "Pi 前端已完成。";
    if (kind === "claude") return "Claude 文档已完成。";
  }
  if (scenario === "pingpong") {
    if (kind === "codex") return `Codex 第 ${turnCount} 轮，请 @pi 继续。`;
    if (kind === "pi") return `Pi 第 ${turnCount} 轮，请 @codex 继续。`;
  }
  if (scenario === "approval" || scenario === "double-approval") {
    return "审批后任务已完成。";
  }
  return `OK:${kind}:${turnCount}`;
};

process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let newline;
  while ((newline = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, newline).trim();
    buffer = buffer.slice(newline + 1);
    if (!line) continue;
    const message = JSON.parse(line);

    if (message.type === "get_state") {
      emit({ id: message.id, type: "response", success: true, data: { sessionId } });
    }
    if (message.type === "prompt") {
      emit({ id: message.id, type: "response", success: true, data: { disposition: "started" } });
      emit({ type: "message_update", assistantMessageEvent: { type: "thinking_delta", delta: "SECRET-THINKING-PI" } });
      emit({ type: "message_update", assistantMessageEvent: { type: "text_delta", delta: buildReply(message.message) } });
      emit({ type: "agent_end" });
      emit({ type: "agent_settled" });
    }
    if (message.type === "user") {
      const prompt = message.message.content;
      if (scenario === "approval" && turnCount === 0) {
        emit({ type: "control_request", request_id: "perm-1", request: { subtype: "can_use_tool", tool_name: "Bash", input: { command: "ls /tmp" } } });
        continue;
      }
      emit({ type: "assistant", session_id: sessionId, message: { content: [{ type: "thinking", thinking: "SECRET-THINKING-CLAUDE" }, { type: "text", text: buildReply(prompt) }] } });
      emit({ type: "result", session_id: sessionId, subtype: "success", is_error: false });
    }
    if (message.type === "control_response" && message.response?.request_id === "perm-1") {
      const allowed = message.response?.response?.behavior === "allow";
      emit({ type: "assistant", session_id: sessionId, message: { content: [{ type: "text", text: allowed ? buildReply("approved") : "权限被拒绝" }] } });
      emit({ type: "result", session_id: sessionId, subtype: "success", is_error: false });
    }
    if (message.method === "initialize") {
      emit({ id: message.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } });
    }
    if (message.method === "thread/start" || message.method === "thread/resume") {
      if (scenario === "fail-start") {
        emit({ id: message.id, error: { code: -32000, message: "simulated startup failure" } });
        continue;
      }
      if (message.params?.threadId) sessionId = message.params.threadId;
      if (message.params?.developerInstructions) systemPrompt = message.params.developerInstructions;
      emit({ id: message.id, result: { thread: { id: sessionId } } });
      emit({ method: "thread/started", params: { thread: { id: sessionId } } });
    }
    if (message.method === "turn/start") {
      const prompt = message.params.input[0].text;
      const thisTurnId = `turn-${turnCount + 1}`;
      emit({ id: message.id, result: { turn: { id: thisTurnId } } });
      if ((scenario === "approval" || scenario === "double-approval") && turnCount === 0) {
        emit({ id: "codex-perm-1", method: "item/commandExecution/requestApproval", params: { command: "ls /tmp", cwd: "/tmp" } });
        continue;
      }
      if (scenario === "fail-turn") {
        emit({ method: "turn/completed", params: { turn: { id: thisTurnId, status: "failed", error: { message: "simulated turn failure" } } } });
        continue;
      }
      const reply = buildReply(prompt);
      emit({ method: "item/reasoning/summaryTextDelta", params: { turnId: thisTurnId, delta: "SECRET-THINKING-CODEX" } });
      emit({ method: "item/agentMessage/delta", params: { turnId: thisTurnId, delta: reply } });
      emit({ method: "turn/completed", params: { turn: { id: thisTurnId, status: "completed" } } });
    }
    if (message.id === "codex-perm-1" && message.result?.decision) {
      const allowed = message.result.decision === "accept";
      if (scenario === "double-approval" && allowed) {
        emit({ id: "codex-perm-2", method: "item/commandExecution/requestApproval", params: { command: "ls /var", cwd: "/tmp" } });
        continue;
      }
      const thisTurnId = `turn-${turnCount + 1}`;
      const reply = allowed ? buildReply("approved") : "权限被拒绝";
      emit({ method: "item/agentMessage/delta", params: { turnId: thisTurnId, delta: reply } });
      emit({ method: "turn/completed", params: { turn: { id: thisTurnId, status: "completed" } } });
    }
    if (message.id === "codex-perm-2" && message.result?.decision) {
      const allowed = message.result.decision === "accept";
      const thisTurnId = `turn-${turnCount + 1}`;
      const reply = allowed ? buildReply("approved-second") : "第二次权限被拒绝";
      emit({ method: "item/agentMessage/delta", params: { turnId: thisTurnId, delta: reply } });
      emit({ method: "turn/completed", params: { turn: { id: thisTurnId, status: "completed" } } });
    }
    if (message.method === "session/new") {
      emit({ id: message.id, result: { sessionId, modes: { availableModes: [{ id: "auto" }, { id: "plan" }] } } });
    }
    if (message.method === "session/load") {
      emit({ id: message.id, result: { modes: { availableModes: [{ id: "auto" }] } } });
    }
    if (message.method === "session/set_mode") {
      emit({ id: message.id, result: {} });
    }
    if (message.method === "session/prompt") {
      pendingAgyPromptId = message.id;
      const prompt = message.params.prompt[0].text;
      emit({ method: "session/update", params: { sessionId, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: buildReply(prompt) } } } });
      emit({ id: pendingAgyPromptId, result: { stopReason: "end_turn" } });
    }
  }
});

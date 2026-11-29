import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startPlatform } from "../../apps/api/test/fixtures/platform.js";

const platform = await startPlatform({ agents: { timeoutMs: 90_000 } });
const workspacePath = fileURLToPath(new URL("./", import.meta.url));
const kinds = process.argv.slice(2).length ? process.argv.slice(2) : ["codex", "pi"];
try {
  const workspace = await platform.admin.post("/api/admin/agent-workspaces").send({ name: "Native verification", path: workspacePath }).expect(201);
  const created = await platform.admin.post("/api/admin/agent-discussions").send({ workspaceId: workspace.body.workspace.id,
    title: "真实 Agent 自动讨论", goal: "讨论退款幂等设计。每轮最多80个中文字符，提到标记 LIVE-729；审阅时回应其他参与者的具体意见。不要调用任何工具。",
    background: "退款服务会收到重复请求和异步回调。", participants: kinds.map((kind, index) => ({ kind, role: index === 0 ? "提出技术方案并汇总" : "独立审查与补充" })) }).expect(201);
  const id = created.body.discussion.id;
  await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  let last = "";
  for (let attempt = 0; attempt < 600; attempt++) {
    const response = await platform.admin.get(`/api/admin/agent-discussions/${id}`).expect(200);
    const detail = response.body;
    const progress = `${detail.discussion.status}:${detail.discussion.stage}:${detail.messages.length}`;
    if (progress !== last) { console.log(progress); last = progress; }
    if (["completed", "failed", "cancelled"].includes(detail.discussion.status)) {
      writeFileSync(new URL(`live-${kinds.join("-")}.json`, import.meta.url), JSON.stringify(detail, null, 2) + "\n");
      console.log(JSON.stringify({ status: detail.discussion.status, error: detail.discussion.error, messages: detail.messages.map((message: any) => ({ sender: message.sender, stage: message.stage, text: message.text, references: message.replyTo.length })) }));
      if (detail.discussion.status !== "completed") process.exitCode = 1;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
} finally { await platform.close(); }

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startPlatform } from "../../apps/api/test/fixtures/platform.js";

const platform = await startPlatform({ agents: { runTimeoutMs: 300_000, idleTimeoutMs: 180_000, discussionTimeoutMs: 600_000 } });
const kinds = ["codex", "claude", "antigravity", "pi"];
try {
  const workspace = await platform.admin.post("/api/admin/agent-workspaces").send({ name: "Native team verification", path: fileURLToPath(new URL("./", import.meta.url)) }).expect(201);
  const created = await platform.admin.post("/api/admin/agent-discussions").send({ workspaceId: workspace.body.workspace.id, hostKind: "codex",
    title: "真实四 Agent 主持协作", goal: "设计任务状态文案映射，标记 TEAM-729。给定八种状态：draft待开始、running进行中、paused已暂停、waiting_user等待你的决定、completed任务已完成、failed执行失败、interrupted执行中断、cancelled已取消。主持人先给出这张映射方案，首轮邀请 Claude、Antigravity、Pi 全部评审，收齐确认后 finish。只判断上述映射是否自洽，不引入新状态或额外功能。不调用工具，所有说明简短，summary最多80字。只讨论，不实施。",
    background: "状态枚举和中文含义已经确定。此次目标是确认映射和前端显示一致；错误详情由独立字段显示，暂停不等于取消。", participants: kinds.map(kind => ({ kind, role: kind === "codex" ? "提出初稿、主持评审、收敛" : "检查遗漏、提出具体疑问或确认" })) }).expect(201);
  const id = created.body.discussion.id;
  await platform.admin.post(`/api/admin/agent-discussions/${id}/start`).expect(202);
  let previous = "";
  for (let attempt = 0; attempt < 600; attempt++) {
    const detail = (await platform.admin.get(`/api/admin/agent-discussions/${id}`).expect(200)).body;
    const progress = `${detail.discussion.status}:round-${detail.discussion.stage}:runs-${detail.runs.length}:messages-${detail.messages.length}`;
    if (previous !== progress) { console.log(progress); previous = progress; }
    if (["completed", "failed", "waiting_user", "cancelled"].includes(detail.discussion.status)) {
      const records = [];
      for (const run of detail.runs) records.push((await platform.admin.get(`/api/admin/agent-discussions/${id}/runs/${run.id}`).expect(200)).body);
      writeFileSync(new URL("live-four-team-ready.json", import.meta.url), JSON.stringify({ detail, records }, null, 2) + "\n");
      console.log(JSON.stringify({ status: detail.discussion.status, error: detail.discussion.error, result: detail.discussion.result, participants: detail.runs.map((run: any) => run.kind) }));
      if (detail.discussion.status !== "completed") process.exitCode = 1;
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
} finally { await platform.close(); }

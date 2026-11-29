import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
const id = randomUUID();
const emit = value => process.stdout.write(JSON.stringify(value) + '\n');
let turn = 0;
function response(text) {
  const input = JSON.parse(text);
  if (input.role === 'host') {
    if (!input.reports.length) return JSON.stringify({ action: 'dispatch', plan: '先检查退款状态机，再根据评审修订。', assignments: [{ agent: 'claude', task: '检查异步回调和幂等约束', mode: 'readonly' }] });
    if (!input.reports.some(report => report.summary.includes('异步回调'))) throw new Error('Host did not receive worker report');
    return JSON.stringify({ action: 'finish', result: '已根据 Claude 的异步回调审查完成状态机方案。', questions: [], uncertainties: [] });
  }
  if (!input.task.includes('异步回调') || !input.plan.includes('退款状态机') || !input.goal.includes('退款')) throw new Error('Worker context is incomplete');
  return JSON.stringify({ action: 'report', status: 'completed', summary: '异步回调需要幂等处理，状态机方案可行。', questions: [], uncertainties: [] });
}
for await (const line of createInterface({ input: process.stdin })) {
  const message = JSON.parse(line);
  if (message.method === 'initialize') emit({ id: message.id, result: {} });
  if (message.method === 'thread/start') emit({ id: message.id, result: { thread: { id } } });
  if (message.method === 'turn/start') {
    const turnId = `turn-${++turn}`;
    emit({ id: message.id, result: { turn: { id: turnId } } });
    emit({ method: 'item/agentMessage/delta', params: { threadId: id, turnId, delta: response(message.params.input[0].text) } });
    emit({ method: 'turn/completed', params: { turn: { id: turnId, status: 'completed' } } });
  }
  if (message.type === 'user') {
    emit({ type: 'assistant', message: { content: [{ type: 'text', text: response(message.message.content) }] } });
    emit({ type: 'result', is_error: false });
  }
}

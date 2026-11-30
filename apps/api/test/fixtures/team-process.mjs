import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { recordTranscript } from './native-transcript.mjs';
const id = randomUUID();
const emit = value => process.stdout.write(JSON.stringify({ ...(['assistant', 'user', 'result'].includes(value.type) ? { session_id: id } : {}), ...value }) + '\n');
let turn = 0;
let steered = '';
let transcriptSequence = 0;
function response(text) {
  const output = respond(text);
  const at = process.argv.indexOf('transcripts');
  if (at !== -1) recordTranscript(process.argv[at + 1], id, JSON.parse(text), output, ++transcriptSequence);
  return output;
}
function respond(text) {
  const input = JSON.parse(text);
  if (input.role === 'host') {
    if (process.argv.includes('verify-native') && input.reports.some(report => report.summary.includes('已验收'))) return JSON.stringify({ action: 'finish', result: '异步回调实施和验收已完成', questions: [], uncertainties: [] });
    if (process.argv.includes('verify-native') && input.reports.some(report => report.summary.includes('已写入'))) return JSON.stringify({ action: 'dispatch', plan: '退款状态机实施完毕，验收异步回调。', assignments: [{ agent: 'claude', task: '验收异步回调的实现', mode: 'readonly' }] });
    if (process.argv.includes('target') && input.inputs.some(value => value.text.includes('ONLY-CLAUDE'))) throw new Error('Targeted input leaked to host');
    if (process.argv.includes('implement') && input.reports.length && !input.reports.some(report => report.summary.includes('已写入'))) return JSON.stringify({ action: 'dispatch', plan: '退款状态机已评审，实施说明文件。', assignments: [{ agent: 'claude', task: '将退款状态机写入 delivery.md', mode: 'workspace_write' }] });
    if (process.argv.includes('ask') && !input.inputs.length) return JSON.stringify({ action: 'ask_user', question: '请确认退款是否需要人工审批？' });
    if (process.argv.includes('correct') && !input.reports.length && !input.correction) return '我建议让 Claude 评审，但是尚未输出调度动作。';
    if (process.argv.includes('review')) {
      if (!input.reports.length) return JSON.stringify({ action: 'dispatch', plan: '退款状态机初稿', assignments: input.members.filter(member => member.kind !== input.kind).map(member => ({ agent: member.kind, task: '评审退款状态机', mode: 'readonly' })) });
      if (input.reports.some(report => report.questions.length)) return JSON.stringify({ action: 'dispatch', plan: '退款状态机修订：补充异步回调幂等', assignments: [{ agent: 'claude', task: '确认异步回调疑问已解决', mode: 'readonly' }] });
      return JSON.stringify({ action: 'finish', result: '全员确认异步回调疑问已解决', questions: [], uncertainties: [] });
    }
    if (!input.reports.length) return JSON.stringify({ action: 'dispatch', plan: '先检查退款状态机，再根据评审修订。', assignments: [{ agent: input.members.find(member => member.kind === 'claude' && member.kind !== input.kind)?.kind ?? input.members.find(member => member.kind !== input.kind).kind, task: '检查异步回调和幂等约束', mode: 'readonly' }] });
    if (!input.reports.some(report => report.summary.includes('异步回调'))) throw new Error('Host did not receive worker report');
    return JSON.stringify({ action: 'finish', result: '已根据 Claude 的异步回调审查完成状态机方案。' + (input.reports.some(report => report.summary.includes('ONLY-CLAUDE')) ? ' 定向补充已处理。' : '') + (input.inputs.some(value => value.text.includes('REQUIRE-901')) ? ' 用户补充 REQUIRE-901 已纳入。' : ''), questions: [], uncertainties: [] });
  }
  if (process.argv.includes('recover') && !existsSync('.failed-once')) { writeFileSync('.failed-once', 'failed'); throw new Error('Worker failed once'); }
  if (process.argv.includes('target') && input.inputs.length) return JSON.stringify({ action: 'report', status: 'completed', summary: '异步回调评审已纳入 ONLY-CLAUDE', questions: [], uncertainties: [] });
  if (process.argv.includes('implement') && input.mode === 'workspace_write') {
    if (!process.argv.some(value => value.includes('Write'))) throw new Error('Write mode was not granted');
    writeFileSync('delivery.md', '# 退款状态机\n异步回调需幂等\n');
    return JSON.stringify({ action: 'report', status: 'completed', summary: '已写入 delivery.md，异步回调设计已验证。', questions: [], uncertainties: [] });
  }
  if (input.task.startsWith('验收') && process.argv.includes('verify-native')) return JSON.stringify({ action: 'report', status: 'completed', summary: '已验收异步回调的实现。', questions: [], uncertainties: [] });
  if (process.argv.includes('review')) return JSON.stringify({ action: 'report', status: 'completed', summary: `${input.kind} 已评审退款状态机`, questions: input.kind === 'claude' && !input.task.startsWith('确认') ? ['异步回调如何幂等？'] : [], uncertainties: [] });
  if (!input.task.includes('异步回调') || !input.plan.includes('退款状态机') || !input.goal.includes('退款')) throw new Error('Worker context is incomplete');
  return JSON.stringify({ action: 'report', status: 'completed', summary: '异步回调需要幂等处理，状态机方案可行。' + (steered ? ' 已收到 STEER-API。' : ''), questions: [], uncertainties: [], handledInputs: steered ? [/inputId:([0-9a-f-]+)/.exec(steered)?.[1]].filter(Boolean) : [] });
}
for await (const line of createInterface({ input: process.stdin })) {
  const message = JSON.parse(line);
  if (message.method === 'initialize' && !process.argv.includes('stall')) emit({ id: message.id, result: { agentCapabilities: { loadSession: false } } });
  if (message.method === 'thread/start') { emit({ id: message.id, result: { thread: { id } } }); emit({ method: 'thread/started', params: { thread: { id } } }); }
  if (message.method === 'thread/resume') emit({ id: message.id, error: { message: 'Fixture session unavailable; rebuild public context' } });
  if (message.method === 'turn/start') {
    const turnId = `turn-${++turn}`;
    emit({ id: message.id, result: { turn: { id: turnId } } });
    const input = JSON.parse(message.params.input[0].text);
    const result = response(message.params.input[0].text);
    setTimeout(() => {
      emit({ method: 'item/agentMessage/delta', params: { threadId: id, turnId, delta: steered && input.role === 'worker' ? response(message.params.input[0].text) : result } });
      emit({ method: 'turn/completed', params: { turn: { id: turnId, status: 'completed' } } });
    }, process.argv.includes('steer') && input.role === 'worker' ? 350 : (process.argv.includes('slow-summary') && JSON.parse(result).action === 'finish') || (process.argv.includes('slow-ask') && JSON.parse(result).action === 'ask_user') ? 150 : 0);
  }
  if (message.method === 'turn/steer') { steered = message.params.input[0].text; emit({ id: message.id, result: {} }); }
  if (message.type === 'user') {
    const input = JSON.parse(message.message.content);
    const count = process.argv.includes('counter') && input.mode === 'workspace_write' ? Number(readFileSync('shared-count.txt', 'utf8')) : undefined;
    emit({ type: 'assistant', message: { content: [{ type: 'thinking', thinking: '核对接口和文件' }, { type: 'tool_use', id: 'read-1', name: 'Read', input: { file_path: 'README.md' } }] } });
    emit({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'read-1', content: '仓库说明' }] } });
    setTimeout(() => {
      if (count !== undefined) writeFileSync('shared-count.txt', String(count + 1));
      emit({ type: 'assistant', message: { content: [{ type: 'text', text: response(message.message.content) }] } });
      const failed = process.argv.includes('write-fail') && JSON.parse(message.message.content).mode === 'workspace_write';
      emit({ type: 'result', is_error: failed, result: failed ? 'SIMULATED_WRITE_FAILURE' : undefined });
    }, count !== undefined ? 200 : process.argv.includes('target') ? 200 : 0);
  }
  if (message.type === 'get_state') emit({ id: message.id, success: true, data: { sessionId: id } });
  if (message.method === 'session/new') emit({ id: message.id, result: { sessionId: id, modes: { availableModes: [{ id: 'plan' }, { id: 'default' }] } } });
  if (message.method === 'session/set_mode') emit({ id: message.id, result: {} });
  if (message.method === 'session/prompt') {
    emit({ method: 'session/update', params: { sessionId: id, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: response(message.params.prompt[0].text) } } } });
    emit({ id: message.id, result: { stopReason: 'end_turn' } });
  }
  if (message.type === 'prompt') {
    emit({ id: message.id, success: true, data: { disposition: 'started' } });
    setTimeout(() => {
      emit({ type: 'message_update', assistantMessageEvent: { type: 'text_delta', delta: response(message.message) } });
      emit({ type: 'agent_settled' });
    }, process.argv.includes('review') ? 180 : 0);
  }
}

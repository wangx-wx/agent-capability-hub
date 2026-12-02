import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import { writeFileSync, existsSync } from 'node:fs';
import { recordTranscript } from './native-transcript.mjs';

const id = randomUUID();
const emit = value => process.stdout.write(JSON.stringify({ ...(['assistant', 'user', 'result'].includes(value.type) ? { session_id: id } : {}), ...value }) + '\n');
let turn = 0;
let steered = '';
let seenRequire = false;
let transcriptSequence = 0;
let workerName = 'claude';

function detectWorker(prompt) {
  for (const name of ['claude', 'pi', 'antigravity']) {
    if (prompt.includes(`@${name}`)) return name;
  }
  return workerName;
}

function respond(kind, text) {
  if (kind === 'codex') {
    workerName = detectWorker(text);
    if (text.includes('REQUIRE-901') || steered.includes('REQUIRE-901')) seenRequire = true;
    if (process.argv.includes('verify-native') && text.includes('已验收')) return '异步回调实施和验收已完成';
    if (process.argv.includes('verify-native') && text.includes('已写入')) return `退款状态机实施完毕，请 @${workerName} 验收异步回调的实现。`;
    if (process.argv.includes('implement') && text.includes('异步回调') && !text.includes('已写入')) return `退款状态机已评审，请 @${workerName} 将退款状态机写入 delivery.md。`;
    if (text.includes('异步回调')) {
      return '已根据异步回调审查完成状态机方案。' + (seenRequire ? ' 用户补充 REQUIRE-901 已纳入。' : '');
    }
    return `先检查退款状态机，请 @${workerName} 检查异步回调和幂等约束。`;
  }
  if (process.argv.includes('recover') && !existsSync('.failed-once')) {
    writeFileSync('.failed-once', 'failed');
    throw new Error('Worker failed once');
  }
  if (process.argv.includes('implement') && text.includes('delivery.md')) {
    writeFileSync('delivery.md', '# 退款状态机\n异步回调需幂等\n');
    return '已写入 delivery.md，异步回调设计已验证。';
  }
  if (process.argv.includes('verify-native') && text.includes('验收')) {
    return '已验收异步回调的实现。';
  }
  return '异步回调需要幂等处理，状态机方案可行。' + (steered ? ' 已收到 STEER-API。' : '');
}

function response(kind, text) {
  const output = respond(kind, text);
  const at = process.argv.indexOf('transcripts');
  if (at !== -1) recordTranscript(process.argv[at + 1], id, { kind, prompt: text }, output, ++transcriptSequence);
  return output;
}

for await (const line of createInterface({ input: process.stdin })) {
  const message = JSON.parse(line);
  if (message.method === 'initialize' && !process.argv.includes('stall')) emit({ id: message.id, result: { agentCapabilities: { loadSession: false } } });
  if (message.method === 'thread/start') {
    if (message.params?.developerInstructions) workerName = detectWorker(message.params.developerInstructions);
    emit({ id: message.id, result: { thread: { id } } });
    emit({ method: 'thread/started', params: { thread: { id } } });
  }
  if (message.method === 'thread/resume') emit({ id: message.id, error: { message: 'Fixture session unavailable; rebuild public context' } });
  if (message.method === 'turn/start') {
    const turnId = `turn-${++turn}`;
    emit({ id: message.id, result: { turn: { id: turnId } } });
    const prompt = message.params.input[0].text;
    const result = response('codex', prompt);
    setTimeout(() => {
      emit({ method: 'item/agentMessage/delta', params: { threadId: id, turnId, delta: result } });
      emit({ method: 'turn/completed', params: { turn: { id: turnId, status: 'completed' } } });
    }, process.argv.includes('slow-summary') && turn >= 2 ? 150 : 0);
  }
  if (message.method === 'turn/steer') { steered = message.params.input[0].text; emit({ id: message.id, result: {} }); }
  if (message.type === 'user') {
    emit({ type: 'assistant', message: { content: [{ type: 'thinking', thinking: '核对接口和文件' }, { type: 'tool_use', id: 'read-1', name: 'Read', input: { file_path: 'README.md' } }] } });
    emit({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'read-1', content: '仓库说明' }] } });
    const text = response('claude', message.message.content);
    emit({ type: 'assistant', message: { content: [{ type: 'text', text }] } });
    emit({ type: 'result', is_error: false });
  }
  if (message.type === 'get_state') emit({ id: message.id, success: true, data: { sessionId: id } });
  if (message.method === 'session/new') emit({ id: message.id, result: { sessionId: id, modes: { availableModes: [{ id: 'auto' }, { id: 'plan' }, { id: 'default' }] } } });
  if (message.method === 'session/set_mode') emit({ id: message.id, result: {} });
  if (message.method === 'session/prompt') {
    emit({ method: 'session/update', params: { sessionId: id, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: response('antigravity', message.params.prompt[0].text) } } } });
    emit({ id: message.id, result: { stopReason: 'end_turn' } });
  }
  if (message.type === 'prompt') {
    emit({ id: message.id, success: true, data: { disposition: 'started' } });
    emit({ type: 'message_update', assistantMessageEvent: { type: 'text_delta', delta: response('pi', message.message) } });
    emit({ type: 'agent_settled' });
  }
}

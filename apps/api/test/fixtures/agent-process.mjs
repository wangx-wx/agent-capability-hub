import { randomUUID } from 'node:crypto';
let buffer = '', marker = '';
const sessionId = randomUUID();
const replyFor = (text) => {
  if (text.startsWith('{"task":')) {
    const task = JSON.parse(text);
    if (task.task === 'proposal') return '建议状态机与幂等键 REQUEST-729。';
    if (task.task === 'review') return task.messages.some(x => x.text.includes('REQUEST-729')) ? '回应提案：需要处理异步回调。' : 'ERROR: missing proposal';
    if (task.task === 'revision') return task.messages.some(x => x.text.includes('异步回调')) ? '修订：状态机、幂等键、异步回调。' : 'ERROR: missing review';
    return task.messages.some(x => x.text.includes('修订：')) ? '最终方案：状态机与幂等。风险：重复回调。实施计划：先验证状态转换。' : 'ERROR: missing revision';
  }
  if (text.startsWith('Remember ')) marker = text.slice(9);
  return text.startsWith('Remember ') ? 'ACK' : marker;
};
const emit = (message) => process.stdout.write(JSON.stringify(message) + '\n');
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let newline;
  while ((newline = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, newline); buffer = buffer.slice(newline + 1);
    const message = JSON.parse(line);
    if (message.type === 'get_state') emit({ id: message.id, type: 'response', success: true, data: { sessionId } });
    if (message.type === 'prompt') {
      emit({ id: message.id, type: 'response', success: true, data: { disposition: 'started' } });
      emit({ type: 'message_update', assistantMessageEvent: { type: 'text_delta', delta: replyFor(message.message) } });
      emit({ type: 'agent_end' });
      emit({ type: 'agent_settled' });
    }
    if (message.type === 'user') {
      const text = message.message.content;
      emit({ type: 'assistant', session_id: sessionId, message: { content: [{ type: 'text', text: replyFor(text) }] } });
      emit({ type: 'result', session_id: sessionId, subtype: 'success', is_error: false });
    }
    if (message.method === 'initialize' && !process.argv.includes('stall')) emit({ id: message.id, result: { protocolVersion: 1 } });
    if (message.method === 'thread/start') emit({ id: message.id, result: { thread: { id: sessionId } } });
    if (message.method === 'session/new') emit({ id: message.id, result: { sessionId, modes: { availableModes: [{ id: 'plan' }] } } });
    if (message.method === 'session/set_mode') emit({ id: message.id, result: {} });
    if (message.method === 'session/prompt') {
      const text = message.params.prompt[0].text;
      emit({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: replyFor(text) } } } });
      emit({ id: message.id, result: { stopReason: 'end_turn' } });
    }
    if (message.method === 'turn/start') {
      emit({ id: message.id, result: { turn: { id: 'fixture-turn' } } });
      const text = message.params.input[0].text;
      if (text === 'Stale') {
        emit({ method: 'turn/completed', params: { turn: { id: 'previous-turn', status: 'completed' } } });
        emit({ method: 'item/agentMessage/delta', params: { delta: 'CURRENT' } });
        emit({ method: 'turn/completed', params: { turn: { id: 'fixture-turn', status: 'completed' } } });
        continue;
      }
      if (text === 'Wait') continue;
      if (text === 'Partial') {
        emit({ method: 'item/agentMessage/delta', params: { delta: 'unfinished' } });
        process.exit(1);
      }
      const reply = replyFor(text);
      const bytes = Buffer.from(JSON.stringify({ method: 'item/agentMessage/delta', params: { delta: reply } }) + '\n');
      for (let offset = 0; offset < bytes.length; offset += 3) process.stdout.write(bytes.subarray(offset, offset + 3));
      emit({ method: 'turn/completed', params: { turn: { id: 'fixture-turn', status: 'completed' } } });
    }
  }
});
process.stdin.on('end', () => process.exit(0));

import { randomUUID } from 'node:crypto';
let buffer = '', marker = '';
const sessionId = randomUUID();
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
      if (message.message.startsWith('Remember ')) marker = message.message.slice(9);
      emit({ type: 'message_update', assistantMessageEvent: { type: 'text_delta', delta: message.message.startsWith('Remember ') ? 'ACK' : marker } });
      emit({ type: 'agent_end' });
      emit({ type: 'agent_settled' });
    }
    if (message.type === 'user') {
      const text = message.message.content;
      if (text.startsWith('Remember ')) marker = text.slice(9);
      emit({ type: 'assistant', session_id: sessionId, message: { content: [{ type: 'text', text: text.startsWith('Remember ') ? 'ACK' : marker }] } });
      emit({ type: 'result', session_id: sessionId, subtype: 'success', is_error: false });
    }
    if (message.method === 'initialize') emit({ id: message.id, result: { protocolVersion: 1 } });
    if (message.method === 'thread/start') emit({ id: message.id, result: { thread: { id: sessionId } } });
    if (message.method === 'session/new') emit({ id: message.id, result: { sessionId, modes: { availableModes: [{ id: 'plan' }] } } });
    if (message.method === 'session/set_mode') emit({ id: message.id, result: {} });
    if (message.method === 'session/prompt') {
      const text = message.params.prompt[0].text;
      if (text.startsWith('Remember ')) marker = text.slice(9);
      emit({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: text.startsWith('Remember ') ? 'ACK' : marker } } } });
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
      if (text.startsWith('Remember ')) marker = text.slice(9);
      const reply = text.startsWith('Remember ') ? 'ACK' : marker;
      const bytes = Buffer.from(JSON.stringify({ method: 'item/agentMessage/delta', params: { delta: reply } }) + '\n');
      for (let offset = 0; offset < bytes.length; offset += 3) process.stdout.write(bytes.subarray(offset, offset + 3));
      emit({ method: 'turn/completed', params: { turn: { id: 'fixture-turn', status: 'completed' } } });
    }
  }
});
process.stdin.on('end', () => process.exit(0));

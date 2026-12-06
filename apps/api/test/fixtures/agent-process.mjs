import { randomUUID } from 'node:crypto';
import { existsSync, writeFileSync, readFileSync } from 'node:fs';
let buffer = '', marker = '', supplemental = false, proposed = false, revisionSeen = false;
let sessionId = randomUUID();
let selectedMode = 'plan';
let threadReady = false;
let pendingAgyPromptId = null;
let lastThreadStartParams = null;
let lastThreadResumeParams = null;
const appendPromptIdx = process.argv.indexOf('--append-system-prompt');
const cliSystemPrompt = appendPromptIdx >= 0 ? process.argv[appendPromptIdx + 1] : null;
const resumeIndex = process.argv.indexOf('--resume') >= 0 ? process.argv.indexOf('--resume') : process.argv.indexOf('--session-id');
if (process.argv.includes('persist') && resumeIndex >= 0 && existsSync('.fixture-session.json')) {
  const saved = JSON.parse(readFileSync('.fixture-session.json', 'utf8'));
  if (process.argv[resumeIndex + 1] === saved.sessionId) { sessionId = saved.sessionId; marker = saved.marker; }
}
const replyFor = (text) => {
  if (text.startsWith('{"task":')) {
    const task = JSON.parse(text);
    revisionSeen ||= task.messages.some(x => x.text.includes('修订：'));
    if (task.task === 'proposal') proposed = true;
    if (process.argv.includes('recover') && task.task === 'review') {
      if (!existsSync('.failed-once')) { writeFileSync('.failed-once', 'fixture failure'); return 'FAIL_REVIEW'; }
      if (!proposed && !task.messages.some(x => x.sender === 'codex' && x.stage === 1)) return 'ERROR: lost own proposal';
    }
    supplemental ||= task.messages.some(x => x.text.includes('REQUIRE-901'));
    if (task.task === 'proposal') return '建议状态机与幂等键 REQUEST-729。';
    if (task.task === 'review') return task.messages.some(x => x.text.includes('REQUEST-729')) ? '回应提案：需要处理异步回调。' : 'ERROR: missing proposal';
    if (task.task === 'revision') return task.messages.some(x => x.text.includes('异步回调')) ? '修订：状态机、幂等键、异步回调。' : 'ERROR: missing review';
    return revisionSeen ? '最终方案：状态机与幂等。风险：重复回调。实施计划：先验证状态转换。' + (supplemental ? ' 用户补充 REQUIRE-901 已纳入。' : '') : 'ERROR: missing revision';
  }
  if (text.startsWith('Remember ')) {
    marker = text.slice(9);
    if (process.argv.includes('persist')) writeFileSync('.fixture-session.json', JSON.stringify({ sessionId, marker }));
  }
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
      if (message.message === 'CheckSystemPrompt') {
        emit({ type: 'message_update', assistantMessageEvent: { type: 'text_delta', delta: JSON.stringify({ cliSystemPrompt, prompt: message.message }) } });
        emit({ type: 'agent_end' });
        emit({ type: 'agent_settled' });
        continue;
      }
      if (message.message === 'CheckCliArgs') {
        emit({ type: 'message_update', assistantMessageEvent: { type: 'text_delta', delta: JSON.stringify(process.argv) } });
        emit({ type: 'agent_end' });
        emit({ type: 'agent_settled' });
        continue;
      }
      if (message.message === 'ExtensionUi') {
        emit({ type: 'extension_ui_request', id: 'ui-1', method: 'confirm', title: 'Proceed?' });
        continue;
      }
      if (message.message === 'Trace') {
        emit({ type: 'message_update', assistantMessageEvent: { type: 'thinking_delta', delta: '检查文件内容' } });
        emit({ type: 'tool_execution_start', toolCallId: 'call-1', toolName: 'read', args: { path: 'README.md' } });
        emit({ type: 'tool_execution_end', toolCallId: 'call-1', toolName: 'read', result: { content: [{ type: 'text', text: 'FILE-CONTENT' }] } });
      }
      emit({ type: 'message_update', assistantMessageEvent: { type: 'text_delta', delta: replyFor(message.message) } });
      emit({ type: 'agent_end' });
      emit({ type: 'agent_settled' });
    }
    if (message.type === 'extension_ui_response' && message.id === 'ui-1') {
      emit({ type: 'message_update', assistantMessageEvent: { type: 'text_delta', delta: message.cancelled ? 'UI-CANCELLED' : 'UI-OK' } });
      emit({ type: 'agent_end' });
      emit({ type: 'agent_settled' });
    }
    if (message.type === 'user') {
      const text = message.message.content;
      if (text === 'CheckSystemPrompt') {
        emit({ type: 'assistant', session_id: sessionId, message: { content: [{ type: 'text', text: JSON.stringify({ cliSystemPrompt, prompt: text }) }] } });
        emit({ type: 'result', session_id: sessionId, subtype: 'success', is_error: false });
        continue;
      }
      if (text === 'CheckCliArgs') {
        emit({ type: 'assistant', session_id: sessionId, message: { content: [{ type: 'text', text: JSON.stringify(process.argv) }] } });
        emit({ type: 'result', session_id: sessionId, subtype: 'success', is_error: false });
        continue;
      }
      if (text === 'Trace') {
        emit({ type: 'assistant', message: { content: [{ type: 'thinking', thinking: '检查文件内容' }, { type: 'tool_use', id: 'call-1', name: 'Read', input: { path: 'README.md' } }] } });
        emit({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'call-1', content: 'FILE-CONTENT' }] } });
      }
      if (text === 'Telemetry') {
        for (let tokens = 0; tokens < 1800; tokens++) emit({ type: 'system', subtype: 'thinking_tokens', thinking_tokens: tokens, session_id: sessionId, uuid: randomUUID() });
        emit({ type: 'assistant', session_id: sessionId, message: { content: [{ type: 'text', text: 'SMALL' }] } });
        emit({ type: 'result', session_id: sessionId, subtype: 'success', is_error: false });
        continue;
      }
      if (text === 'LongReply') {
        emit({ type: 'assistant', session_id: sessionId, message: { content: [{ type: 'text', text: 'x'.repeat(100) }] } });
        emit({ type: 'result', session_id: sessionId, subtype: 'success', is_error: false });
        continue;
      }
      if (text === 'Fatal') { emit({ type: 'result', subtype: 'error_during_execution', is_error: true, result: 'quota_exhausted' }); continue; }
      if (text === 'Retry') {
        emit({ type: 'system', subtype: 'api_retry', error: 'rate_limit', attempt: 1, max_retries: 10, retry_delay_ms: 20 });
        setTimeout(() => {
          emit({ type: 'assistant', session_id: sessionId, message: { content: [{ type: 'text', text: 'RECOVERED' }] } });
          emit({ type: 'result', session_id: sessionId, subtype: 'success', is_error: false });
        }, 20);
        continue;
      }
      if (text === 'Permission') { emit({ type: 'control_request', request_id: 'permission-1', request: { subtype: 'can_use_tool', tool_name: 'Write', input: { file_path: '/tmp/outside.txt' } } }); continue; }
      emit({ type: 'assistant', session_id: sessionId, message: { content: [{ type: 'text', text: replyFor(text) }] } });
      emit({ type: 'result', session_id: sessionId, subtype: 'success', is_error: false });
    }
    if (message.type === 'control_response' && message.response?.request_id === 'permission-1') {
      const allowed = message.response?.response?.behavior === 'allow';
      emit({ type: 'assistant', session_id: sessionId, message: { content: [{ type: 'text', text: allowed ? 'APPROVED' : 'DECLINED' }] } });
      emit({ type: 'result', session_id: sessionId, subtype: 'success', is_error: false });
    }
    if (message.method === 'initialize' && !process.argv.includes('stall')) {
      if (process.argv.includes('experimental-only') && message.params.capabilities?.experimentalApi !== true) emit({ id: message.id, error: { message: 'Experimental capability negotiation required' } });
      else emit({ id: message.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: process.argv.includes('persist') } } });
    }
    if (message.method === 'config/read') {
      emit({ id: message.id, result: { config: { mcp_servers: { demo: { command: 'echo' }, docs: { url: 'https://example.com/mcp' } } } } });
    }
    if (message.method === 'skills/list') {
      emit({
        id: message.id,
        result: {
          data: [{
            cwd: message.params?.cwds?.[0] ?? process.cwd(),
            skills: [
              { name: 'demo-skill', path: '/tmp/demo-skill/SKILL.md', enabled: true },
              { name: 'disabled-skill', path: '/tmp/disabled-skill/SKILL.md', enabled: false },
            ],
          }],
        },
      });
    }
    if (message.method === 'thread/start') {
      lastThreadStartParams = message.params;
      emit({ id: message.id, result: { thread: { id: sessionId } } });
      setTimeout(() => { threadReady = true; emit({ method: 'thread/started', params: { thread: { id: sessionId } } }); }, process.argv.includes('startup-late') ? 80 : 0);
    }
    if (message.method === 'turn/steer') {
      if (message.params.expectedTurnId !== 'fixture-turn') { emit({ id: message.id, error: { message: 'Wrong active turn' } }); continue; }
      emit({ id: message.id, result: {} });
      emit({ method: 'item/agentMessage/delta', params: { turnId: 'fixture-turn', delta: message.params.input[0].text } });
      emit({ method: 'turn/completed', params: { turn: { id: 'fixture-turn', status: 'completed' } } });
    }
    if (message.method === 'thread/resume') {
      lastThreadResumeParams = message.params;
      if (!existsSync('.fixture-session.json')) { emit({ id: message.id, error: { message: 'Session not found' } }); continue; }
      const saved = JSON.parse(readFileSync('.fixture-session.json', 'utf8'));
      sessionId = saved.sessionId; marker = saved.marker;
      emit({ id: message.id, result: { thread: { id: sessionId } } });
    }
    if (message.method === 'session/new') emit({ id: message.id, result: { sessionId, modes: { availableModes: [{ id: 'default' }, { id: 'auto' }, { id: 'plan' }] } } });
    if (message.method === 'session/load') {
      const saved = JSON.parse(readFileSync('.fixture-session.json', 'utf8')); sessionId = saved.sessionId; marker = saved.marker;
      emit({ id: message.id, result: { modes: { availableModes: [{ id: 'plan' }, { id: 'auto' }] } } });
    }
    if (message.method === 'session/set_mode') { selectedMode = message.params.modeId; emit({ id: message.id, result: {} }); }
    if (message.id === 0 && message.result?.decision) {
      const allowed = message.result.decision === 'accept';
      emit({ method: 'item/agentMessage/delta', params: { turnId: 'fixture-turn', delta: allowed ? 'APPROVED' : 'DECLINED' } });
      emit({ method: 'turn/completed', params: { turn: { id: 'fixture-turn', status: 'completed' } } });
    }
    if (message.id === 'agy-perm-1' && message.result?.outcome) {
      const outcome = message.result.outcome;
      const allowed = outcome.outcome === 'selected';
      const label = allowed && outcome.optionId === 'allow-always' ? 'APPROVED-ALWAYS' : allowed ? 'APPROVED' : 'DECLINED';
      emit({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: label } } } });
      emit({ id: pendingAgyPromptId, result: { stopReason: 'end_turn' } });
    }
    if (message.id === 0 && message.error?.code === -32601) {
      if (pendingAgyPromptId !== null) {
        emit({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'UNSUPPORTED-REPLIED' } } } });
        emit({ id: pendingAgyPromptId, result: { stopReason: 'end_turn' } });
      } else {
        emit({ method: 'item/agentMessage/delta', params: { turnId: 'fixture-turn', delta: 'CODEX-UNSUPPORTED-REPLIED' } });
        emit({ method: 'turn/completed', params: { turn: { id: 'fixture-turn', status: 'completed' } } });
      }
    }
    if (message.method === 'session/prompt') {
      pendingAgyPromptId = message.id;
      const text = message.params.prompt[0].text;
      if (text.includes('EchoPrompt')) {
        emit({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } } });
        emit({ id: message.id, result: { stopReason: 'end_turn' } });
        continue;
      }
      if (text === 'UnsupportedRequest') {
        emit({ jsonrpc: '2.0', id: 0, method: 'session/unsupported', params: {} });
        continue;
      }
      if (text === 'Permission') {
        emit({ jsonrpc: '2.0', method: 'session/request_permission', id: 'agy-perm-1', params: { toolCall: { title: 'Write /tmp/outside.txt', rawInput: { command: 'cp a /tmp/outside.txt', path: '/tmp/outside.txt' } }, options: [{ kind: 'allow_once', optionId: 'allow', name: '允许本次' }, { kind: 'allow_always', optionId: 'allow-always', name: '始终允许' }] } });
        continue;
      }
      if (text === 'WriteNative') {
        if (selectedMode !== 'auto') { emit({ method: 'session/request_permission', id: 'write-permission', params: { options: [{ kind: 'allow_once', optionId: 'allow' }] } }); continue; }
        writeFileSync('native-delivery.md', 'AGY-WRITE-942\n');
        emit({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'WRITTEN' } } } });
        emit({ id: message.id, result: { stopReason: 'end_turn' } }); continue;
      }
      if (text === 'Active') {
        for (let index = 1; index <= 6; index++) setTimeout(() => {
          emit({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'step' } } } });
          if (index === 6) emit({ id: message.id, result: { stopReason: 'end_turn' } });
        }, index * 50);
        continue;
      }
      if (text === 'Trace') {
        emit({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: '检查文件内容' } } } });
        emit({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'tool_call', toolCallId: 'call-1', title: 'Read', rawInput: { path: 'README.md' } } } });
        emit({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'tool_call_update', toolCallId: 'call-1', status: 'completed', rawOutput: 'FILE-CONTENT' } } });
      }
      emit({ method: 'session/update', params: { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: replyFor(text) } } } });
      emit({ id: message.id, result: { stopReason: 'end_turn' } });
    }
    if (message.method === 'turn/start') {
      if (process.argv.includes('startup-late') && !threadReady) { emit({ id: message.id, error: { message: 'Thread still starting' } }); continue; }
      emit({ id: message.id, result: { turn: { id: 'fixture-turn' } } });
      const text = message.params.input[0].text;
      if (text === 'Trace') {
        emit({ method: 'item/reasoning/summaryTextDelta', params: { turnId: 'fixture-turn', delta: '检查文件内容' } });
        emit({ method: 'item/started', params: { turnId: 'fixture-turn', item: { id: 'call-1', type: 'commandExecution', command: 'cat README.md' } } });
        emit({ method: 'item/completed', params: { turnId: 'fixture-turn', item: { id: 'call-1', type: 'commandExecution', command: 'cat README.md', aggregatedOutput: 'FILE-CONTENT' } } });
      }
      if (text === 'Stale') {
        emit({ method: 'turn/completed', params: { turn: { id: 'previous-turn', status: 'completed' } } });
        emit({ method: 'item/agentMessage/delta', params: { turnId: 'previous-turn', delta: 'OLD' } });
        emit({ method: 'item/agentMessage/delta', params: { delta: 'CURRENT' } });
        emit({ method: 'turn/completed', params: { turn: { id: 'fixture-turn', status: 'completed' } } });
        continue;
      }
      if (text === 'Permission') {
        emit({ id: 0, method: 'item/commandExecution/requestApproval', params: { command: ['rm', '/tmp/outside.txt'], cwd: '/tmp' } });
        continue;
      }
      if (text === 'UnsupportedRequest') {
        emit({ id: 0, method: 'item/tool/requestUserInput', params: { prompt: 'choose' } });
        continue;
      }
      if (text === 'Noise') {
        process.stdout.write('WARNING: non-json plugin log line\n');
        emit({ method: 'item/agentMessage/delta', params: { turnId: 'fixture-turn', delta: 'AFTER-NOISE' } });
        emit({ method: 'turn/completed', params: { turn: { id: 'fixture-turn', status: 'completed' } } });
        continue;
      }
      if (text === 'ActiveOutputDelta') {
        for (let index = 1; index <= 5; index++) setTimeout(() => {
          emit({ method: 'item/commandExecution/outputDelta', params: { turnId: 'fixture-turn', delta: `chunk-${index}` } });
          if (index === 5) {
            emit({ method: 'item/agentMessage/delta', params: { turnId: 'fixture-turn', delta: 'ALIVE-OK' } });
            emit({ method: 'turn/completed', params: { turn: { id: 'fixture-turn', status: 'completed' } } });
          }
        }, index * 40);
        continue;
      }
      if (text === 'CheckThreadParams') {
        emit({ method: 'item/agentMessage/delta', params: { turnId: 'fixture-turn', delta: JSON.stringify(lastThreadResumeParams ?? lastThreadStartParams) } });
        emit({ method: 'turn/completed', params: { turn: { id: 'fixture-turn', status: 'completed' } } });
        continue;
      }
      if (text === 'StderrTimeout') {
        process.stderr.write('waiting on upstream mcp\n');
        continue;
      }
      if (text === 'Wait') continue;
      if (text === 'BrokenEvent') { emit({ method: 'item/agentMessage/delta' }); continue; }
      if (text === 'Partial') {
        emit({ method: 'item/agentMessage/delta', params: { delta: 'unfinished' } });
        process.exit(1);
      }
      const reply = replyFor(text);
      if (reply === 'FAIL_REVIEW') { emit({ method: 'turn/completed', params: { turn: { id: 'fixture-turn', status: 'failed', error: { message: 'Review failed once' } } } }); continue; }
      if (process.argv.includes('slow-summary') && text.startsWith('{"task":"summary"')) {
        setTimeout(() => {
          emit({ method: 'item/agentMessage/delta', params: { delta: reply } });
          emit({ method: 'turn/completed', params: { turn: { id: 'fixture-turn', status: 'completed' } } });
        }, 120);
        continue;
      }
      const bytes = Buffer.from(JSON.stringify({ method: 'item/agentMessage/delta', params: { delta: reply } }) + '\n');
      for (let offset = 0; offset < bytes.length; offset += 3) process.stdout.write(bytes.subarray(offset, offset + 3));
      emit({ method: 'turn/completed', params: { turn: { id: 'fixture-turn', status: 'completed' } } });
    }
  }
});
process.stdin.on('end', () => process.exit(0));

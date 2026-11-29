import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const cwd = resolve('dev-artifacts/agent-collab-20261129');
const selected = process.argv.slice(2);
const results = [];
for (const kind of selected.length ? selected : ['codex', 'claude', 'antigravity', 'pi']) {
  const events = [], texts = [], errors = [];
  let buffer = '', sequence = 0, sessionId, completed = 0, phase = 'init';
  const prompts = ['Do not use tools. Remember the marker ORCHID-729. Reply only ACK.', 'Do not use tools. What marker did I ask you to remember? Reply only the marker.'];
  const commands = {
    codex: ['codex', ['app-server']],
    claude: ['claude', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--tools', 'Read,Grep,Glob', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--permission-mode', 'plan']],
    antigravity: ['agy', ['acp', '--stdio']],
    pi: ['pi', ['--mode', 'rpc', '--tools', 'read,grep,find,ls', '--no-extensions', '--no-mcp', '--session-dir', cwd]],
  };
  const [command, args] = commands[kind];
  const child = spawn(command, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'], detached: true });
  const send = (message) => child.stdin.write(JSON.stringify(message) + '\n');
  const rpc = (method, params) => send({ jsonrpc: '2.0', id: ++sequence, method, params });
  const prompt = () => {
    phase = 'prompt';
    if (kind === 'codex') rpc('turn/start', { threadId: sessionId, input: [{ type: 'text', text: prompts[completed] }] });
    if (kind === 'antigravity') rpc('session/prompt', { sessionId, prompt: [{ type: 'text', text: prompts[completed] }] });
    if (kind === 'claude') send({ type: 'user', message: { role: 'user', content: prompts[completed] } });
    if (kind === 'pi') send({ id: String(++sequence), type: 'prompt', message: prompts[completed] });
  };
  const finish = () => { completed++; if (completed < 2) prompt(); else child.stdin.end(); };
  const timeout = setTimeout(() => { errors.push('Probe timeout (90 seconds)'); process.kill(-child.pid, 'SIGKILL'); }, 90_000);
  child.stderr.on('data', (chunk) => { if (errors.join('').length < 2000) errors.push(chunk.toString().slice(0, 1000)); });
  child.stdout.on('data', (chunk) => {
    buffer += chunk.toString();
    let newline;
    while ((newline = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newline); buffer = buffer.slice(newline + 1);
      let e; try { e = JSON.parse(line); } catch { continue; }
      events.push(e.method ?? e.type ?? `response:${e.id}`);
      if (e.error) errors.push(JSON.stringify(e.error));
      if (kind === 'codex') {
        if (e.id === 1 && e.result) { send({ method: 'initialized', params: {} }); rpc('thread/start', { cwd, approvalPolicy: 'never', sandbox: 'read-only' }); }
        else if (e.id === 2 && e.result) { sessionId = e.result.thread.id; prompt(); }
        if (e.method === 'item/agentMessage/delta') texts.push(e.params.delta);
        if (e.method === 'turn/completed') { if (e.params.turn.error) errors.push(JSON.stringify(e.params.turn.error)); finish(); }
      }
      if (kind === 'antigravity') {
        if (e.id === 1 && e.result) rpc('session/new', { cwd, mcpServers: [] });
        else if (e.id === 2 && e.result) { sessionId = e.result.sessionId; events.push({ modes: e.result.modes }); rpc('session/set_mode', { sessionId, modeId: 'plan' }); }
        else if (e.id === 3 && e.result) prompt();
        else if (e.id >= 4 && e.result?.stopReason) finish();
        if (e.method === 'session/update' && e.params.update.sessionUpdate === 'agent_message_chunk') texts.push(e.params.update.content.text);
        if (e.method === 'session/request_permission') send({ jsonrpc: '2.0', id: e.id, result: { outcome: { outcome: 'cancelled' } } });
      }
      if (kind === 'claude') {
        if (e.session_id) sessionId = e.session_id;
        if (e.type === 'assistant') texts.push(...e.message.content.filter(x => x.type === 'text').map(x => x.text));
        if (e.type === 'result') { if (e.is_error) errors.push(JSON.stringify(e.errors ?? e.result)); finish(); }
      }
      if (kind === 'pi') {
        if (e.type === 'response' && e.command === 'get_state' && phase === 'init') { sessionId = e.data.sessionId; prompt(); }
        if (e.type === 'message_update' && e.assistantMessageEvent?.type === 'text_delta') texts.push(e.assistantMessageEvent.delta);
        if (e.type === 'message_end' && e.message?.errorMessage) errors.push(e.message.errorMessage);
        if (e.type === 'agent_settled') finish();
      }
    }
  });
  if (kind === 'codex') rpc('initialize', { clientInfo: { name: 'ach_probe', version: '1.0' } });
  if (kind === 'antigravity') rpc('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }, clientInfo: { name: 'ach_probe', version: '1.0' } });
  if (kind === 'claude') prompt();
  if (kind === 'pi') send({ id: String(++sequence), type: 'get_state' });
  await new Promise((done) => { child.on('exit', done); child.on('error', (error) => { errors.push(error.message); done(); }); });
  clearTimeout(timeout);
  const result = { kind, completed, sessionId, text: texts.join(''), errors, events };
  results.push(result);
  console.log(JSON.stringify(result));
}
writeFileSync(resolve(cwd, 'native-probe.json'), JSON.stringify(results, null, 2) + '\n');

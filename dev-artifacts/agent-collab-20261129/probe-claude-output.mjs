import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const records = [];
const child = spawn('claude', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--session-id', randomUUID(),
  '--tools', 'Read,Grep,Glob', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--permission-mode', 'plan'],
  { cwd: fileURLToPath(new URL('./', import.meta.url)), stdio: ['pipe', 'pipe', 'pipe'], detached: true });
let buffer = '', total = 0;
const stop = () => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} };
const timer = setTimeout(stop, 90_000);
child.stdout.setEncoding('utf8');
child.stdout.on('data', (chunk) => {
  total += Buffer.byteLength(chunk);
  if (total > 4 * 1024 * 1024) { console.log('4 MiB protocol diagnostic cap'); stop(); return; }
  buffer += chunk;
  let newline;
  while ((newline = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, newline); buffer = buffer.slice(newline + 1);
    let event; try { event = JSON.parse(line); } catch { continue; }
    const content = Array.isArray(event.message?.content) ? event.message.content : [];
    const record = { type: event.type, subtype: event.subtype, bytes: Buffer.byteLength(line),
      parts: content.map(part => ({ type: part.type, bytes: Buffer.byteLength(JSON.stringify(part)), tool: part.name })), isError: event.is_error };
    records.push(record); console.log(JSON.stringify(record));
    if (event.type === 'result') child.stdin.end();
  }
});
child.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: JSON.stringify({ task: 'proposal',
  instruction: '请使用中文讨论，仅阅读项目。回应 messages 中的具体意见，说明依据和未决分歧。',
  goal: '讨论退款幂等设计。每轮最多80个中文字符，提到标记 LIVE-729；审阅时回应其他参与者的具体意见。不要调用任何工具。',
  background: '退款服务会收到重复请求和异步回调。', role: '独立审查与补充', messages: [] }) } }) + '\n');
await new Promise((done) => { child.once('exit', done); child.once('error', done); });
clearTimeout(timer);
writeFileSync(new URL('claude-output-sizes.json', import.meta.url), JSON.stringify({ total, records }, null, 2) + '\n');

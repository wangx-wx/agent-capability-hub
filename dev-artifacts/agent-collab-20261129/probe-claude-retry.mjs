import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const records = [];
const child = spawn('claude', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--session-id', randomUUID(),
  '--tools', 'Read,Grep,Glob', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--permission-mode', 'plan'],
  { cwd: fileURLToPath(new URL('./', import.meta.url)), stdio: ['pipe', 'pipe', 'pipe'], detached: true });
let buffer = '';
const timer = setTimeout(() => { console.log('90-second diagnostic deadline'); process.kill(-child.pid, 'SIGKILL'); }, 90_000);
child.stdout.setEncoding('utf8');
child.stdout.on('data', (chunk) => {
  buffer += chunk;
  let newline;
  while ((newline = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, newline); buffer = buffer.slice(newline + 1);
    let event; try { event = JSON.parse(line); } catch { continue; }
    const record = { type: event.type, subtype: event.subtype, error: event.error, attempt: event.attempt, maxRetries: event.max_retries,
      delayMs: event.retry_delay_ms, statusCode: event.status_code, keys: Object.keys(event) };
    if (event.type === 'assistant') record.text = event.message.content.filter(part => part.type === 'text').map(part => part.text).join('').slice(0, 500);
    if (event.type === 'result') { record.result = event.result; record.isError = event.is_error; child.stdin.end(); }
    records.push(record); console.log(JSON.stringify(record));
  }
});
child.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: 'Do not use tools. Reply only ACK.' } }) + '\n');
await new Promise((done) => { child.once('exit', done); child.once('error', done); });
clearTimeout(timer);
writeFileSync(new URL('claude-retry-events.json', import.meta.url), JSON.stringify(records, null, 2) + '\n');

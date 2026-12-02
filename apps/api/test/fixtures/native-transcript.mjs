import { mkdirSync, appendFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
const tails = new Map();
const tinyPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jgN8AAAAASUVORK5CYII=';

export function recordTranscript(root, sessionId, input, output, sequence) {
  const now = new Date().toISOString();
  const cwd = process.cwd();
  const prompt = typeof input.prompt === 'string' ? input.prompt : JSON.stringify(input);
  let path, records;
  if (input.kind === 'codex') {
    path = join(root, 'codex', '2026/11/29', `rollout-2026-11-29-${sessionId}.jsonl`);
    records = [
      ...(!existsSync(path) ? [{ type: 'session_meta', payload: { id: sessionId, cwd } }] : []),
      { type: 'event_msg', payload: { type: 'user_message', message: prompt } },
      { type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: prompt }] } },
      { type: 'response_item', payload: { type: 'reasoning', summary: [{ type: 'summary_text', text: '先确认退款状态机的边界' }] } },
      { type: 'response_item', payload: { type: 'message', role: 'assistant', channel: 'commentary', content: [{ type: 'output_text', text: '我先检查项目文档。' }] } },
      { type: 'response_item', payload: { type: 'function_call', name: 'exec_command', call_id: `command-${sequence}`, arguments: '{"cmd":"cat README.md"}' } },
      { type: 'response_item', payload: { type: 'function_call_output', call_id: `command-${sequence}`, output: '退款状态机文档' } },
      { type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: output }] } },
    ];
  } else if (input.kind === 'claude') {
    path = join(root, 'claude', cwd.replaceAll('/', '-'), `${sessionId}.jsonl`);
    const user = randomUUID(), assistant = randomUUID(), result = randomUUID();
    records = [
      { uuid: user, parentUuid: tails.get(sessionId) ?? null, sessionId, cwd, type: 'user', message: { role: 'user', content: prompt } },
      { uuid: assistant, parentUuid: user, sessionId, cwd, type: 'assistant', message: { role: 'assistant', content: [
        { type: 'thinking', thinking: '后端需要检查幂等约束' }, { type: 'text', text: '我正在检查后端接口。' },
        { type: 'tool_use', id: `read-${sequence}`, name: 'Read', input: { file_path: 'README.md' } }] } },
      { uuid: result, parentUuid: assistant, sessionId, cwd, type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `read-${sequence}`, content: [
        { type: 'text', text: '原生文件中的仓库说明' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: tinyPng } },
      ] }] } },
      { uuid: randomUUID(), parentUuid: result, sessionId, cwd, type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: output }] } },
    ];
  } else if (input.kind === 'pi') {
    path = join(root, 'pi', `--${cwd.replaceAll('/', '-')}--`, `2026-11-29_${sessionId}.jsonl`);
    const user = randomUUID(), assistant = randomUUID(), result = randomUUID();
    records = [
      ...(!existsSync(path) ? [{ type: 'session', id: sessionId, cwd, version: 3 }] : []),
      { type: 'message', id: user, parentId: tails.get(sessionId) ?? null, message: { role: 'user', content: prompt } },
      { type: 'message', id: assistant, parentId: user, message: { role: 'assistant', content: [{ type: 'thinking', thinking: '快速核对状态转移' }, { type: 'text', text: '我先读取状态机。' }, { type: 'toolCall', id: `pi-read-${sequence}`, name: 'read', arguments: { path: 'README.md' } }] } },
      { type: 'message', id: result, parentId: assistant, message: { role: 'toolResult', toolCallId: `pi-read-${sequence}`, toolName: 'read', content: [
        { type: 'text', text: 'Pi 原生读取结果' }, { type: 'image', mimeType: 'image/png', data: tinyPng },
      ] } },
      { type: 'message', id: randomUUID(), parentId: result, message: { role: 'assistant', content: [{ type: 'text', text: output }] } },
    ];
  } else {
    path = join(root, 'antigravity', sessionId, '.system_generated/logs/transcript.jsonl');
    records = [
      { type: 'USER_INPUT', step_index: sequence * 3, source: 'USER', status: 'DONE', content: prompt },
      { type: 'GENERIC', step_index: sequence * 3 + 1, source: 'TOOL', status: 'DONE', content: '读取 README.md：Antigravity 原生执行结果' },
      { type: 'PLANNER_RESPONSE', step_index: sequence * 3 + 2, source: 'MODEL', status: 'DONE', thinking: '页面需要呈现退款处理状态', content: output },
    ];
  }
  mkdirSync(join(path, '..'), { recursive: true });
  if (input.kind === 'claude' || input.kind === 'pi') tails.set(sessionId, records.at(-1).uuid ?? records.at(-1).id);
  appendFileSync(path, records.map(record => JSON.stringify({ timestamp: now, created_at: now, ...record })).join('\n') + '\n');
}

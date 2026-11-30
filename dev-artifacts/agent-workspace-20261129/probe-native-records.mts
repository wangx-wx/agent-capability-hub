import { readFile, writeFile } from 'node:fs/promises';
import { TranscriptFiles } from '../../apps/api/src/modules/agents/transcript-files.ts';
import type { AgentKind } from '../../apps/api/src/modules/agents/session.ts';
const report = JSON.parse(await readFile(new URL('../agent-team-20261129/live-four-team-ready.json', import.meta.url), 'utf8'));
const files = new TranscriptFiles();
const summary = [];
for (const kind of ['codex', 'claude', 'pi', 'antigravity'] as AgentKind[]) {
  const ids = [...new Set(report.detail.runs.filter((run: any) => run.kind === kind).map((run: any) => run.sessionId))] as string[];
  for (const id of ids) {
    const result = await files.read(kind, id);
    if (!result || !result.entries.length) throw new Error(`${kind}: no native transcript found`);
    const counts = Object.fromEntries([...new Set(result.entries.map(entry => entry.type))].map(type => [type, result.entries.filter(entry => entry.type === type).length]));
    summary.push({ kind, sessionId: id, recordCount: result.entries.length, counts });
  }
}
await writeFile(new URL('native-records-observed.json', import.meta.url), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary));

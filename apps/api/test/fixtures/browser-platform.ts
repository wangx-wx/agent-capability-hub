import { createApp } from "../../src/app.js";
import { createDatabase } from "../../src/database/client.js";
import { initializeDatabase } from "../../src/database/initialize.js";
import { startMcpSource } from "./mcp-source.js";
import { startRestSource } from "./rest-source.js";
import { skillMarkdown, startGitHubSource } from "./github-source.js";
import { fileURLToPath } from "node:url";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const database = createDatabase(":memory:");
await initializeDatabase(database, { adminUsername: "browser-admin", adminPassword: "browser-test-password" });
const source = await startMcpSource();
const rest = await startRestSource();
const github = await startGitHubSource({ "skills/browser-review/SKILL.md": skillMarkdown("browser-review", "审阅代码变更"), "skills/special-workflow/SKILL.md": skillMarkdown("special-workflow", "角色可见工作流") });
const transcripts = mkdtempSync(join(tmpdir(), "ach-browser-records-"));
const secondaryPath = join(transcripts, "other-project"); mkdirSync(secondaryPath);
const legacyPath = join(transcripts, "legacy-project"); mkdirSync(legacyPath);
const agent = { executable: process.execPath, args: [fileURLToPath(new URL("./team-process.mjs", import.meta.url)), "transcripts", transcripts] };
const app = createApp(database, { skills: { apiUrl: github.apiUrl, rawUrl: github.rawUrl }, agents: { commands: { codex: agent, claude: agent, antigravity: agent, pi: agent },
  folderPicker: { executable: process.execPath, args: [fileURLToPath(new URL("./folder-picker.mjs", import.meta.url))] },
  sessionRoots: { codex: join(transcripts, "codex"), claude: join(transcripts, "claude"), pi: join(transcripts, "pi"), antigravity: join(transcripts, "antigravity") } } });
app.get("/__fixture__/workspace", (_request, response) => response.json({ path: process.cwd(), secondaryPath, legacyPath }));
app.get("/__fixture__/targets", (_request, response) => response.json({ mcp: source.url, rest: rest.url, document: "http://127.0.0.1:3310/__fixture__/openapi" }));
app.get("/__fixture__/openapi", (_request, response) => response.type("text/yaml").send(`openapi: 3.1.0\nservers:\n  - url: ${rest.url}\npaths:\n  /url-read:\n    get:\n      operationId: url-read\n`));
const server = app.listen(3310, "127.0.0.1");
async function close() {
  await app.locals.closeMcp();
  await source.close();
  await rest.close();
  await github.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await database.destroy();
  rmSync(transcripts, { recursive: true, force: true });
  process.exit(0);
}
process.once("SIGINT", () => void close());
process.once("SIGTERM", () => void close());

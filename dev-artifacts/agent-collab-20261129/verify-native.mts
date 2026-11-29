import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startAgent, type AgentKind } from "../../apps/api/src/modules/agents/session.js";

for (const kind of process.argv.slice(2) as AgentKind[]) {
  let session;
  const result: Record<string, unknown> = { kind, status: "failed" };
  try {
    session = await startAgent(kind, fileURLToPath(new URL("./", import.meta.url)), { timeoutMs: 90_000 });
    result.first = await session.run("Do not use tools. Remember the marker VERIFY-842. Reply only ACK.");
    result.second = await session.run("Do not use tools. Repeat the marker from the previous turn.");
    result.sessionId = session.id;
    if (!String(result.second).includes("VERIFY-842")) throw new Error("Native reply did not retain the marker");
    result.status = "passed";
  } catch (error) { result.error = error instanceof Error ? error.message : String(error); process.exitCode = 1; }
  finally { await session?.close(); }
  writeFileSync(new URL(`native-${kind}-production.json`, import.meta.url), JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result));
}

import { access } from "node:fs/promises";
import { constants } from "node:fs";
import { isAbsolute, join, delimiter } from "node:path";
import { AGENT_KINDS, type AgentOptions } from "./session.js";

const names = { codex: "Codex", claude: "Claude Code", antigravity: "Antigravity CLI", pi: "Pi" };
export async function agentCatalog(options: AgentOptions) {
  return Promise.all(AGENT_KINDS.map(async (kind) => {
    const executable = options.commands?.[kind]?.executable ?? (kind === "antigravity" ? "agy" : kind);
    const candidates = isAbsolute(executable) ? [executable] : (process.env.PATH ?? "").split(delimiter).filter(Boolean).map((path) => join(path, executable));
    let installed = false;
    for (const path of candidates) {
      try { await access(path, constants.X_OK); installed = true; break; } catch { /* Try the next PATH entry. */ }
    }
    return { kind, name: names[kind], installed, executable, authentication: "checked_on_start" };
  }));
}

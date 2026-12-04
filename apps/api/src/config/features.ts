export function isAgentCollaborationEnabled(raw = process.env.AGENT_COLLABORATION_ENABLED): boolean {
  if (raw === undefined || raw.trim() === "") return true;
  const normalized = raw.trim().toLowerCase();
  if (normalized === "true" || normalized === "1") return true;
  if (normalized === "false" || normalized === "0") return false;
  throw new Error(`Invalid AGENT_COLLABORATION_ENABLED value "${raw}". Expected "true" or "false".`);
}

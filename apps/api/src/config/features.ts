export type SessionCookieSameSite = "strict" | "lax" | "none";

export function isAgentCollaborationEnabled(raw = process.env.AGENT_COLLABORATION_ENABLED): boolean {
  if (raw === undefined || raw.trim() === "") return true;
  const normalized = raw.trim().toLowerCase();
  if (normalized === "true" || normalized === "1") return true;
  if (normalized === "false" || normalized === "0") return false;
  throw new Error(`Invalid AGENT_COLLABORATION_ENABLED value "${raw}". Expected "true" or "false".`);
}

export function parseOriginList(raw = process.env.CORS_ALLOWED_ORIGINS): string[] {
  if (!raw || raw.trim() === "") return [];
  return raw
    .split(",")
    .map((item) => item.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

export function resolveMcpPublicOrigin(raw = process.env.MCP_PUBLIC_ORIGIN): string | null {
  if (!raw || raw.trim() === "") return null;
  const trimmed = raw.trim().replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid MCP_PUBLIC_ORIGIN value "${raw}". Expected a valid HTTP(S) origin.`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Invalid MCP_PUBLIC_ORIGIN protocol "${parsed.protocol}". Expected http: or https:.`);
  }
  return trimmed;
}

export function sessionCookieOptions(rawSameSite = process.env.SESSION_COOKIE_SAME_SITE): {
  httpOnly: true;
  sameSite: SessionCookieSameSite;
  secure: boolean;
  path: "/";
} {
  const normalized = (rawSameSite ?? "").trim().toLowerCase();
  let sameSite: SessionCookieSameSite = "strict";
  if (normalized === "" || normalized === "strict") {
    sameSite = "strict";
  } else if (normalized === "lax") {
    sameSite = "lax";
  } else if (normalized === "none") {
    sameSite = "none";
  } else {
    throw new Error(`Invalid SESSION_COOKIE_SAME_SITE value "${rawSameSite}". Expected "strict", "lax", or "none".`);
  }
  return {
    httpOnly: true,
    sameSite,
    secure: sameSite === "none" ? true : process.env.NODE_ENV === "production",
    path: "/",
  };
}

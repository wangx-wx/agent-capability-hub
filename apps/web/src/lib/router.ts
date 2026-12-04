import { useCallback, useEffect, useState } from "react";
import type { ViewId } from "../types";

export interface RouteState {
  view: ViewId;
  keyOwnerId?: string;
  discussionId?: string;
}

const ADMIN_VIEWS = new Set<ViewId>(["users", "roles", "skill-sources"]);
const ALL_VIEWS = new Set<ViewId>(["overview", "services", "audit", "users", "roles", "keys", "skills", "skill-sources", "agent-discussions"]);

export const VIEW_TITLES: Record<ViewId, string> = {
  overview: "概览",
  services: "MCP 服务",
  audit: "调用审计",
  users: "用户",
  roles: "角色与授权",
  keys: "API Keys",
  skills: "Skills 广场",
  "skill-sources": "Skills 来源",
  "agent-discussions": "Agent 协作",
};

/** Parses window.location.hash into a normalized route; root defaults to the public Skills Plaza. */
export function parseHashRoute(hash: string): RouteState {
  const raw = hash.replace(/^#/, "").replace(/^\/+/, "");
  if (!raw) return { view: "skills" };
  const segments = raw.split("/").filter(Boolean);
  if (segments[0] === "users" && segments.length === 3 && segments[2] === "keys") {
    return { view: "keys", keyOwnerId: decodeURIComponent(segments[1]) };
  }
  if (segments[0] === "agent-discussions" && segments.length >= 2) {
    return { view: "agent-discussions", discussionId: decodeURIComponent(segments[1]) };
  }
  const candidate = segments[0] as ViewId;
  if (ALL_VIEWS.has(candidate)) {
    return { view: candidate };
  }
  return { view: "skills" };
}

/** Formats a RouteState into a canonical hash URL. */
export function buildHashRoute(view: ViewId, keyOwnerId?: string, discussionId?: string): string {
  if (view === "keys" && keyOwnerId) {
    return `#/users/${encodeURIComponent(keyOwnerId)}/keys`;
  }
  if (view === "agent-discussions" && discussionId) {
    return `#/agent-discussions/${encodeURIComponent(discussionId)}`;
  }
  return `#/${view}`;
}

function normalizeForUser(route: RouteState, isAdmin: boolean, agentCollaborationEnabled = true): RouteState {
  if (!agentCollaborationEnabled && route.view === "agent-discussions") {
    return { view: "skills" };
  }
  if (!isAdmin && ADMIN_VIEWS.has(route.view)) {
    return { view: "overview" };
  }
  if (!isAdmin && route.keyOwnerId) {
    return { view: "keys" };
  }
  return route;
}

/**
 * Synchronizes view state with window.location.hash, enforces admin route
 * guards, resets scroll position on view change, and updates document.title.
 */
export function useHashRoute(isAdmin: boolean, guardActive = true, agentCollaborationEnabled = true) {
  const [route, setRoute] = useState<RouteState>(() => parseHashRoute(window.location.hash));

  useEffect(() => {
    const sync = () => {
      const parsed = parseHashRoute(window.location.hash);
      if (!agentCollaborationEnabled && parsed.view === "agent-discussions") {
        const fallback: RouteState = { view: "skills" };
        if (window.location.hash !== "#/skills") {
          window.history.replaceState(null, "", "#/skills");
        }
        setRoute(fallback);
        return;
      }
      if (!guardActive) {
        setRoute(parsed);
        return;
      }
      const next = normalizeForUser(parsed, isAdmin, agentCollaborationEnabled);
      if (next.view !== "skills" || window.location.hash) {
        const targetHash = buildHashRoute(next.view, next.keyOwnerId, next.discussionId);
        if (window.location.hash !== targetHash) {
          window.history.replaceState(null, "", targetHash);
        }
      }
      setRoute(next);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [isAdmin, guardActive, agentCollaborationEnabled]);

  useEffect(() => {
    document.title =
      route.view === "skills"
        ? "Agent Hub · Skills 广场"
        : `${VIEW_TITLES[route.view]} · Agent 能力中台`;
    window.scrollTo(0, 0);
  }, [route.view, route.keyOwnerId, route.discussionId]);

  const navigate = useCallback(
    (view: ViewId, keyOwnerId?: string, discussionId?: string) => {
      const next = normalizeForUser({ view, keyOwnerId, discussionId }, isAdmin, agentCollaborationEnabled);
      const targetHash = buildHashRoute(next.view, next.keyOwnerId, next.discussionId);
      setRoute(next);
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      } else {
        window.scrollTo(0, 0);
      }
    },
    [isAdmin, agentCollaborationEnabled],
  );

  return { route, navigate };
}

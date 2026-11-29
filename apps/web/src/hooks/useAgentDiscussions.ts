import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "../lib/api";
import type { AgentWorkspace, CodingAgent, Discussion, DiscussionDetail } from "../types/agents";

export function useAgentDiscussions() {
  const [workspaces, setWorkspaces] = useState<AgentWorkspace[]>([]);
  const [agents, setAgents] = useState<CodingAgent[]>([]);
  const [topics, setTopics] = useState<Discussion[]>([]);
  const [selected, setSelected] = useState(() => localStorage.getItem("ach.discussion") ?? "");
  const [detail, setDetail] = useState<DiscussionDetail | null>(null);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const accept = useCallback((value: DiscussionDetail) => {
    setDetail(value);
    setTopics((list) => list.some((topic) => topic.id === value.discussion.id)
      ? list.map((topic) => topic.id === value.discussion.id ? value.discussion : topic) : [value.discussion, ...list]);
  }, []);
  const select = useCallback((id: string) => { setSelected(id); localStorage.setItem("ach.discussion", id); }, []);
  useEffect(() => {
    let active = true;
    void Promise.all([api<{ workspaces: AgentWorkspace[] }>("/api/admin/agent-workspaces"), api<{ agents: CodingAgent[] }>("/api/admin/coding-agents"),
      api<{ discussions: Discussion[] }>("/api/admin/agent-discussions")]).then(([workspace, agent, topic]) => {
      if (!active) return;
      setWorkspaces(workspace.workspaces); setAgents(agent.agents); setTopics(topic.discussions);
      if (selected && !topic.discussions.some((item) => item.id === selected)) select("");
    }).catch((reason) => { if (active) setError(errorMessage(reason)); });
    return () => { active = false; };
  // The remembered topic is checked only when this page mounts.
  }, []);
  useEffect(() => {
    setDetail(null); setConnected(false);
    if (!selected) return;
    let active = true, received = false;
    const controller = new AbortController();
    const stream = new EventSource(`/api/admin/agent-discussions/${selected}/events`);
    stream.onopen = () => { if (active) setConnected(true); };
    stream.addEventListener("snapshot", (event) => {
      if (!active) return;
      received = true; accept(JSON.parse((event as MessageEvent).data)); setError("");
    });
    stream.onerror = () => {
      if (!active) return;
      setConnected(false);
      void api<DiscussionDetail>(`/api/admin/agent-discussions/${selected}`, { signal: controller.signal })
        .catch((reason) => { if (active) setError(errorMessage(reason)); });
    };
    void api<DiscussionDetail>(`/api/admin/agent-discussions/${selected}`, { signal: controller.signal })
      .then((value) => { if (active && !received) accept(value); }).catch((reason) => { if (active) setError(errorMessage(reason)); });
    return () => { active = false; controller.abort(); stream.close(); };
  }, [selected, accept]);

  async function perform<T>(work: () => Promise<T>): Promise<T> {
    setBusy(true); setError("");
    try { return await work(); } catch (reason) { setError(errorMessage(reason)); throw reason; } finally { setBusy(false); }
  }
  const saveWorkspace = (name: string, path: string) => perform(async () => {
    const value = await api<{ workspace: AgentWorkspace }>("/api/admin/agent-workspaces", { method: "POST", body: JSON.stringify({ name, path }) });
    setWorkspaces((list) => [...list, value.workspace]); return value.workspace;
  });
  const create = (input: unknown) => perform(async () => {
    const value = await api<DiscussionDetail>("/api/admin/agent-discussions", { method: "POST", body: JSON.stringify(input) });
    select(value.discussion.id); accept(value);
  });
  const action = (name: "start" | "pause" | "cancel") => perform(async () => {
    accept(await api<DiscussionDetail>(`/api/admin/agent-discussions/${selected}/${name}`, { method: "POST" }));
  });
  const send = (text: string) => perform(async () => {
    accept(await api<DiscussionDetail>(`/api/admin/agent-discussions/${selected}/messages`, { method: "POST", body: JSON.stringify({ text }) }));
  });
  return { workspaces, agents, topics, detail, selected, select, error, connected, busy, saveWorkspace, create, action, send };
}

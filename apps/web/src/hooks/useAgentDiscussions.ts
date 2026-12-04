import { useCallback, useEffect, useState } from "react";
import { API_BASE_URL, api, apiUrl, errorMessage } from "../lib/api";
import type { AgentWorkspace, ApprovalDecision, CodingAgent, Discussion, DiscussionDetail, AgentRun, DiscussionMessage, AgentAssignment, PendingApproval, RunDetail, RunEvent } from "../types/agents";

export function useAgentDiscussions(routeDiscussionId = "", onSelectDiscussion?: (id: string) => void) {
  const [workspaces, setWorkspaces] = useState<AgentWorkspace[]>([]);
  const [agents, setAgents] = useState<CodingAgent[]>([]);
  const [topics, setTopics] = useState<Discussion[]>([]);
  const [selected, setSelected] = useState(routeDiscussionId);
  const [detail, setDetail] = useState<DiscussionDetail | null>(null);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [runDetail, setRunDetail] = useState<RunDetail | null>(null);
  const [recordRevision, setRecordRevision] = useState(0);
  const accept = useCallback((value: DiscussionDetail) => {
    setDetail(value);
    setTopics((list) => list.some((topic) => topic.id === value.discussion.id)
      ? list.map((topic) => topic.id === value.discussion.id ? value.discussion : topic) : [value.discussion, ...list]);
  }, []);
  const select = useCallback((id: string) => {
    setSelected(id);
    onSelectDiscussion?.(id);
  }, [onSelectDiscussion]);
  useEffect(() => {
    setSelected(routeDiscussionId);
  }, [routeDiscussionId]);
  useEffect(() => {
    let active = true;
    void Promise.all([api<{ workspaces: AgentWorkspace[] }>("/api/agent-workspaces"), api<{ agents: CodingAgent[] }>("/api/coding-agents"),
      api<{ discussions: Discussion[] }>("/api/agent-discussions")]).then(([workspace, agent, topic]) => {
      if (!active) return;
      setWorkspaces(workspace.workspaces); setAgents(agent.agents); setTopics(topic.discussions);
      if (routeDiscussionId && !topic.discussions.some((item) => item.id === routeDiscussionId)) select("");
    }).catch((reason) => { if (active) setError(errorMessage(reason)); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    setDetail(null); setRunDetail(null); setConnected(false);
    if (!selected) return;
    let active = true, received = false;
    const controller = new AbortController();
    const stream = new EventSource(apiUrl(`/api/agent-discussions/${selected}/events`), {
      withCredentials: Boolean(API_BASE_URL),
    });
    stream.onopen = () => { if (active) setConnected(true); };
    stream.addEventListener("snapshot", (event) => {
      if (!active) return;
      received = true; accept(JSON.parse((event as MessageEvent).data)); setError("");
    });
    stream.addEventListener("run-event", event => {
      if (!active) return;
      const value = JSON.parse((event as MessageEvent).data) as RunEvent;
      setRecordRevision(current => current + 1);
      setRunDetail(current => current?.run.id === value.runId && !current.events.some(item => item.sequence === value.sequence)
        ? { ...current, run: value.type === "run_completed" ? { ...current.run, status: value.data.status as string, error: value.data.error as string ?? null }
          : value.type === "changes" ? { ...current.run, changes: JSON.stringify(value.data) } : current.run, events: [...current.events, value] } : current);
      setDetail(current => {
        if (!current) return current;
        const data = value.data;
        let updated = current;
        if (value.type === "task_status") updated = { ...current, discussion: { ...current.discussion, ...data } };
        if (value.type === "assignments") updated = { ...current, assignments: data.assignments as AgentAssignment[], discussion: { ...current.discussion, stage: data.stage as number } };
        if (value.type === "message") {
          const message = data.message as DiscussionMessage;
          updated = { ...current, messages: current.messages.some(item => item.id === message.id) ? current.messages : [...current.messages, message] };
        }
        if (value.type === "run_started") {
          const run = data.run as AgentRun;
          updated = { ...current, runs: current.runs.some(item => item.id === run.id) ? current.runs : [...current.runs, run],
            members: current.members.map(member => member.id === data.memberId ? { ...member, status: "running", text: "" } : member) };
        }
        if (value.type === "text") {
          const run = current.runs.find(item => item.id === value.runId);
          updated = { ...current, runs: current.runs.map(item => item.id === value.runId ? { ...item, partialText: item.partialText + String(data.text ?? "") } : item),
            members: current.members.map(member => member.kind === run?.kind ? { ...member, text: member.text + String(data.text ?? "") } : member) };
        }
        if (value.type === "run_completed") updated = { ...current,
          runs: current.runs.map(run => run.id === value.runId ? { ...run, status: data.status as string, error: data.error as string ?? null, completedAt: value.createdAt } : run),
          members: current.members.map(member => member.id === data.memberId ? { ...member, status: data.status === "failed" ? "failed" : "ready", text: "" } : member) };
        if (value.type === "input_status") updated = { ...current, messages: current.messages.map(message => (data.ids as string[]).includes(message.id) ? { ...message, inputStatus: data.status as string } : message) };
        if (value.type === "member_status") updated = { ...current, members: current.members.map(member => member.id === data.id ? { ...member, status: data.status as string, error: data.error as string ?? null } : member) };
        if (value.type === "members_stopped") updated = { ...current, members: current.members.map(member => ({ ...member, status: (data.members as Array<{ id: string; status: string }>).find(item => item.id === member.id)?.status ?? member.status, text: "" })) };
        if (value.type === "approval_required") {
          const approval = data.approval as PendingApproval;
          const list = current.approvals ?? [];
          updated = { ...current, approvals: list.some(item => item.id === approval.id) ? list : [...list, approval],
            members: current.members.map(member => member.kind === approval.kind ? { ...member, status: "waiting_approval" } : member) };
        }
        if (value.type === "approval_resolved") {
          updated = { ...current, approvals: (current.approvals ?? []).filter(item => item.id !== data.id),
            members: current.members.map(member => member.kind === data.kind ? { ...member, status: "running" } : member) };
        }
        if (value.type === "run_completed") {
          const run = current.runs.find(item => item.id === value.runId);
          updated = { ...updated, assignments: current.assignments.map(assignment => assignment.id === run?.assignmentId ? { ...assignment, status: data.status as string } : assignment) };
        }
        return updated;
      });
      if (value.type === "task_status") setTopics(list => list.map(topic => topic.id === selected ? { ...topic, ...value.data } : topic));
    });
    stream.onerror = () => {
      if (!active) return;
      setConnected(false);
      void api<DiscussionDetail>(`/api/agent-discussions/${selected}`, { signal: controller.signal })
        .catch((reason) => { if (active) setError(errorMessage(reason)); });
    };
    void api<DiscussionDetail>(`/api/agent-discussions/${selected}`, { signal: controller.signal })
      .then((value) => { if (active && !received) accept(value); }).catch((reason) => { if (active) setError(errorMessage(reason)); });
    return () => { active = false; controller.abort(); stream.close(); };
  }, [selected, accept]);

  async function perform<T>(work: () => Promise<T>): Promise<T> {
    setBusy(true); setError("");
    try { return await work(); } catch (reason) { setError(errorMessage(reason)); throw reason; } finally { setBusy(false); }
  }
  const saveWorkspace = (name: string, path: string) => perform(async () => {
    const value = await api<{ workspace: AgentWorkspace }>("/api/agent-workspaces", { method: "POST", body: JSON.stringify({ name, path }) });
    setWorkspaces((list) => [...list, value.workspace]); return value.workspace;
  });
  const removeWorkspace = (id: string) => perform(async () => {
    await api(`/api/agent-workspaces/${id}`, { method: "DELETE" });
    setWorkspaces((list) => list.filter((item) => item.id !== id));
    setTopics((list) => {
      const removedIds = new Set(list.filter((item) => item.workspaceId === id).map((item) => item.id));
      if (selected && removedIds.has(selected)) { select(""); setDetail(null); }
      return list.filter((item) => item.workspaceId !== id);
    });
  });
  const removeDiscussion = (id: string) => perform(async () => {
    await api(`/api/agent-discussions/${id}`, { method: "DELETE" });
    setTopics((list) => list.filter((item) => item.id !== id));
    if (selected === id) { select(""); setDetail(null); }
  });
  const create = (input: unknown) => perform(async () => {
    const value = await api<DiscussionDetail>("/api/agent-discussions", { method: "POST", body: JSON.stringify(input) });
    select(value.discussion.id); accept(value);
  });
  const action = (name: "start" | "pause" | "cancel" | "continue") => perform(async () => {
    accept(await api<DiscussionDetail>(`/api/agent-discussions/${selected}/${name}`, { method: "POST" }));
  });
  const resolveApproval = (approvalId: string, decision: ApprovalDecision, optionId?: string) => perform(async () => {
    accept(await api<DiscussionDetail>(`/api/agent-discussions/${selected}/approvals/${approvalId}`, { method: "POST", body: JSON.stringify({ decision, optionId }) }));
  });
  const send = (text: string, recipient?: string) => perform(async () => {
    accept(await api<DiscussionDetail>(`/api/agent-discussions/${selected}/messages`, { method: "POST", body: JSON.stringify({ text, recipient }) }));
  });
  const viewRun = (id: string) => perform(async () => { setRunDetail(await api<RunDetail>(`/api/agent-discussions/${selected}/runs/${id}`)); });
  const chooseFolder = () => perform(async () => (await api<{ path: string | null }>("/api/agent-workspaces/select-folder", { method: "POST" })).path);
  return { workspaces, agents, topics, detail, selected, select, error, connected, busy, saveWorkspace, removeWorkspace, removeDiscussion, create, action, resolveApproval, send, runDetail, viewRun, chooseFolder, recordRevision, closeRun: () => setRunDetail(null) };
}

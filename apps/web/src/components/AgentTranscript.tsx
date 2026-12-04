import { useEffect, useMemo, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowDown, Brain, CheckCircle2, ChevronRight, Layers, MessageSquare, RefreshCw, Terminal, XCircle } from "lucide-react";
import { useAgentTranscript } from "../hooks/useAgentTranscript";
import type { AgentKind, ApprovalDecision, PendingApproval, TranscriptEntry } from "../types/agents";
import { AGENT_NAMES } from "../types/agents";
import { AGENT_VISUAL_THEMES, AgentAvatar } from "./AgentBrandIcon";
import { ApprovalCard } from "./AgentTimeline";
import { Button, cn } from "./ui";

type PairedTool = {
  id: string;
  tool: string;
  callId?: string;
  summary: string;
  inputText: string;
  outputText: string;
  images: string[];
  failed: boolean;
  isDiff: boolean;
  truncated?: boolean;
};

type DisplayBlock =
  | { kind: "input"; id: string; summary: string; full: string; truncated?: boolean }
  | { kind: "thinking"; id: string; text: string; truncated?: boolean }
  | { kind: "message"; id: string; text: string; truncated?: boolean }
  | { kind: "error"; id: string; text: string }
  | { kind: "image"; id: string; dataUrl: string }
  | { kind: "tool"; id: string; item: PairedTool }
  | { kind: "tool_group"; id: string; items: PairedTool[] };

const isDiffTool = (tool: string) => /edit|write|patch|diff|apply|replace/i.test(tool);

function summarizeToolInput(tool: string, input: unknown): string {
  if (!input) return "";
  if (typeof input === "string") return input.slice(0, 80);
  if (typeof input === "object") {
    const record = input as Record<string, unknown>;
    for (const key of ["command", "cmd", "file_path", "path", "TargetFile", "query", "pattern"]) {
      if (typeof record[key] === "string" && record[key]) return String(record[key]).slice(0, 80);
    }
  }
  return tool;
}

function summarizeInputText(text: string): { summary: string; full: string } {
  const trimmed = text.trim();
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === "object" && (parsed.task || parsed.goal)) {
      return { summary: String(parsed.task || parsed.goal).slice(0, 90), full: JSON.stringify(parsed, null, 2) };
    }
  } catch { /* Plain text prompt. */ }
  const firstLine = trimmed.split("\n").find(line => line.trim()) ?? "收到的任务或补充";
  return { summary: firstLine.slice(0, 90), full: trimmed };
}

function buildDisplayBlocks(entries: TranscriptEntry[]): DisplayBlock[] {
  const raw: DisplayBlock[] = [];
  const toolIndex = new Map<string, PairedTool>();

  for (const entry of entries) {
    const last = raw.at(-1);
    if (entry.type === "thinking") {
      if (last?.kind === "thinking") { last.text += entry.text; last.truncated ||= entry.truncated; }
      else raw.push({ kind: "thinking", id: entry.id, text: entry.text, truncated: entry.truncated });
      continue;
    }
    if (entry.type === "message") {
      if (last?.kind === "message") { last.text += entry.text; last.truncated ||= entry.truncated; }
      else raw.push({ kind: "message", id: entry.id, text: entry.text, truncated: entry.truncated });
      continue;
    }
    if (entry.type === "input") {
      const { summary, full } = summarizeInputText(entry.text);
      raw.push({ kind: "input", id: entry.id, summary, full, truncated: entry.truncated });
      continue;
    }
    if (entry.type === "error") {
      raw.push({ kind: "error", id: entry.id, text: entry.text });
      continue;
    }
    if (entry.type === "tool_call") {
      const tool = entry.tool ?? entry.text ?? "tool";
      const item: PairedTool = {
        id: entry.id,
        tool,
        callId: entry.callId,
        summary: summarizeToolInput(tool, entry.input),
        inputText: entry.input === undefined ? "" : typeof entry.input === "string" ? entry.input : JSON.stringify(entry.input, null, 2),
        outputText: "",
        images: [],
        failed: false,
        isDiff: isDiffTool(tool),
        truncated: entry.truncated,
      };
      if (entry.callId) toolIndex.set(entry.callId, item);
      raw.push({ kind: "tool", id: entry.id, item });
      continue;
    }
    if (entry.type === "tool_result" || entry.type === "activity") {
      const existing = entry.callId ? toolIndex.get(entry.callId) : undefined;
      if (existing) {
        existing.outputText = entry.text;
        existing.truncated ||= entry.truncated;
        continue;
      }
      const tool = entry.tool ?? (entry.type === "activity" ? "执行记录" : "执行结果");
      raw.push({
        kind: "tool",
        id: entry.id,
        item: { id: entry.id, tool, callId: entry.callId, summary: entry.text.split("\n")[0]?.slice(0, 80) ?? "", inputText: "", outputText: entry.text, images: [], failed: false, isDiff: isDiffTool(tool), truncated: entry.truncated },
      });
      continue;
    }
    if (entry.type === "image") {
      const existing = entry.callId ? toolIndex.get(entry.callId) : undefined;
      if (existing && entry.imageDataUrl) existing.images.push(entry.imageDataUrl);
      else if (entry.imageDataUrl) raw.push({ kind: "image", id: entry.id, dataUrl: entry.imageDataUrl });
    }
  }

  const grouped: DisplayBlock[] = [];
  for (const block of raw) {
    if (block.kind !== "tool") { grouped.push(block); continue; }
    const prev = grouped.at(-1);
    if (prev?.kind === "tool") {
      grouped[grouped.length - 1] = { kind: "tool_group", id: `${prev.id}:group`, items: [prev.item, block.item] };
    } else if (prev?.kind === "tool_group") {
      prev.items.push(block.item);
    } else {
      grouped.push(block);
    }
  }
  return grouped;
}

function RichText({ text }: { text: string }) {
  return (
    <div className="text-[13px] leading-7 break-words [overflow-wrap:anywhere] [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h1]:text-lg [&_h2]:text-base [&_h3]:font-semibold [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-[var(--bg-code)] [&_pre]:text-[var(--text-code)] [&_pre]:p-3 [&_pre]:text-xs [&_code]:font-mono [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:border-[var(--border-subtle)] [&_td]:px-3 [&_th]:border [&_th]:border-[var(--border-subtle)] [&_th]:px-3 [&_a]:text-[var(--primary)]">
      <Markdown remarkPlugins={[remarkGfm]} components={{ a: ({ children, ...props }) => <a {...props} target="_blank" rel="noreferrer">{children}</a> }}>{text}</Markdown>
    </div>
  );
}

function ToolRow({ item, defaultOpen }: { item: PairedTool; defaultOpen: boolean }) {
  const preClass = "mt-2 max-h-72 overflow-y-auto rounded-xl bg-[var(--bg-code)] text-[var(--text-code)] border border-[var(--border-code)] p-3 text-xs leading-5 font-mono whitespace-pre-wrap break-words [overflow-wrap:anywhere]";
  return (
    <details open={defaultOpen} className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
      <summary className="cursor-pointer flex items-center gap-2 text-xs text-[var(--text-secondary)] list-none">
        <ChevronRight size={13} className="shrink-0 transition-transform group-open:rotate-90 text-[var(--text-tertiary)]" />
        {item.failed ? <XCircle size={13} className="shrink-0 text-[var(--status-err)]" /> : <CheckCircle2 size={13} className="shrink-0 text-[var(--status-ok)]" />}
        <span className="font-mono font-semibold text-[var(--text-primary)]">{item.tool}</span>
        {item.summary && <span className="truncate font-mono text-[11px] text-[var(--text-tertiary)]">{item.summary}</span>}
        <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-[var(--text-tertiary)] shrink-0">
          {item.isDiff ? "DIFF" : "TOOL"}
        </span>
      </summary>
      {item.inputText && <pre className={preClass}>{item.inputText}</pre>}
      {item.outputText && (
        <pre className={preClass}>
          {item.isDiff
            ? item.outputText.split("\n").map((line, index) => (
              <span
                key={index}
                className={cn(
                  "block -mx-3 px-3",
                  line.startsWith("+") && "bg-emerald-500/15 text-emerald-300",
                  line.startsWith("-") && "bg-rose-500/15 text-rose-300",
                )}
              >
                {line || " "}
              </span>
            ))
            : item.outputText}
        </pre>
      )}
      {item.images.map((src, index) => <img key={index} src={src} alt={`${item.tool} 图片结果 ${index + 1}`} loading="lazy" className="mt-2 max-h-80 max-w-full rounded-lg border border-[var(--border-subtle)] object-contain" />)}
    </details>
  );
}

function TimelineNode({ dotColor, children }: { dotColor: string; children: React.ReactNode }) {
  return (
    <div className="relative pl-6">
      <span
        aria-hidden="true"
        style={{ borderColor: dotColor }}
        className="absolute left-0 top-3.5 w-2.5 h-2.5 rounded-full bg-[var(--bg-canvas)] border-2 ring-4 ring-[var(--bg-canvas)]"
      />
      {children}
    </div>
  );
}

export function AgentTranscript({
  taskId,
  kind,
  revision,
  approvals = [],
  busy = false,
  onResolveApproval,
}: {
  taskId: string;
  kind: AgentKind;
  revision: number;
  approvals?: PendingApproval[];
  busy?: boolean;
  onResolveApproval?: (id: string, decision: ApprovalDecision, optionId?: string) => void;
}) {
  const state = useAgentTranscript(taskId, kind, revision);
  const scroll = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const [following, setFollowing] = useState(true);
  const [expandAll, setExpandAll] = useState(false);
  const theme = AGENT_VISUAL_THEMES[kind];

  const blocks = useMemo(() => buildDisplayBlocks(state.page?.entries ?? []), [state.page?.entries]);

  useEffect(() => { follow.current = true; setFollowing(true); }, [taskId, kind]);
  useEffect(() => { if (follow.current && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight; }, [state.page, approvals.length]);

  return (
    <section aria-label="Agent 会话记录" className="flex flex-col flex-1 min-h-0 relative">
      <div className="px-5 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md flex flex-wrap gap-2 items-center justify-between text-xs text-[var(--text-tertiary)]">
        <span className="flex items-center gap-2">
          <AgentAvatar kind={kind} size="sm" />
          <span className="font-semibold text-[var(--text-primary)]">{AGENT_NAMES[kind]}</span>
          <span>· {state.page?.sessions.some(session => session.source === "native") ? "原生会话记录" : "实时/平台记录"}</span>
        </span>
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => setExpandAll(value => !value)}>
            <Layers size={13} />{expandAll ? "收起过程" : "展开过程"}
          </Button>
          <Button size="sm" variant="ghost" onClick={state.refresh}><RefreshCw size={13} />刷新记录</Button>
        </div>
      </div>

      <div
        ref={scroll}
        onScroll={() => {
          const element = scroll.current;
          if (!element) return;
          const value = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
          follow.current = value;
          setFollowing(value);
        }}
        className="flex-1 min-h-0 overflow-y-auto px-5 py-5"
      >
        <div className="max-w-[860px] mx-auto space-y-3">
          {state.error && <p role="alert" className="text-[13px] text-[var(--status-err)]">{state.error}</p>}
          {state.page?.previousCursor && (
            <Button size="sm" loading={state.loadingOlder} onClick={() => { follow.current = false; setFollowing(false); void state.older(); }}>
              加载更早记录
            </Button>
          )}
          {!blocks.length && !approvals.length && (
            <div className="py-12 text-center text-[13px] text-[var(--text-tertiary)]">
              <Terminal size={28} className="mx-auto mb-3 opacity-70" />
              {state.page ? "此 Agent 尚无执行记录，被 @ 或开始任务后会在这里显示。" : "正在读取会话记录…"}
            </div>
          )}

          {blocks.length > 0 && (
            <div className="relative space-y-3 before:content-[''] before:absolute before:left-[4.5px] before:top-4 before:bottom-4 before:w-px before:bg-gradient-to-b before:from-[var(--border-strong)] before:to-[var(--border-subtle)]">
              {blocks.map(block => {
                if (block.kind === "input") {
                  return (
                    <TimelineNode key={block.id} dotColor="var(--primary)">
                      <details open={expandAll} className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
                        <summary className="cursor-pointer flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)] list-none">
                          <ChevronRight size={13} className="shrink-0 transition-transform group-open:rotate-90 text-[var(--text-tertiary)]" />
                          <MessageSquare size={13} className="shrink-0 text-[var(--primary)]" />
                          <span className="truncate">输入：{block.summary}</span>
                          <span className="ml-auto font-mono text-[10px] uppercase text-[var(--text-tertiary)] shrink-0">INPUT</span>
                        </summary>
                        <pre className="mt-2.5 max-h-64 overflow-y-auto rounded-lg bg-[var(--bg-subtle)] p-2.5 text-xs leading-6 font-mono whitespace-pre-wrap break-words">{block.full}</pre>
                      </details>
                    </TimelineNode>
                  );
                }
                if (block.kind === "thinking") {
                  const preview = block.text.trim().split("\n")[0]?.slice(0, 60) ?? "";
                  return (
                    <TimelineNode key={block.id} dotColor="var(--status-warn)">
                      <details open={expandAll} className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3.5 py-2.5">
                        <summary className="cursor-pointer flex items-center gap-2 text-xs text-[var(--text-secondary)] list-none">
                          <ChevronRight size={13} className="shrink-0 transition-transform group-open:rotate-90 text-[var(--text-tertiary)]" />
                          <Brain size={13} className="shrink-0 text-amber-500" />
                          <span className="font-medium">思考过程（{block.text.length} 字）</span>
                          {preview && <span className="truncate text-[var(--text-tertiary)]">· {preview}</span>}
                          <span className="ml-auto font-mono text-[10px] uppercase text-[var(--text-tertiary)] shrink-0">THINK</span>
                        </summary>
                        <div className="mt-2.5 pt-2 border-t border-[var(--border-subtle)] text-[var(--text-secondary)]"><RichText text={block.text} /></div>
                      </details>
                    </TimelineNode>
                  );
                }
                if (block.kind === "tool") {
                  return (
                    <TimelineNode key={block.id} dotColor={block.item.failed ? "var(--status-err)" : "var(--status-ok)"}>
                      <ToolRow item={block.item} defaultOpen={expandAll} />
                    </TimelineNode>
                  );
                }
                if (block.kind === "tool_group") {
                  const names = [...new Set(block.items.map(item => item.tool))].slice(0, 4).join(", ");
                  return (
                    <TimelineNode key={block.id} dotColor="var(--status-ok)">
                      <details open={expandAll} className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-3 space-y-2">
                        <summary className="cursor-pointer flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)] list-none">
                          <ChevronRight size={13} className="shrink-0 transition-transform group-open:rotate-90 text-[var(--text-tertiary)]" />
                          <Terminal size={13} className="shrink-0 text-[var(--status-ok)]" />
                          <span>执行了 {block.items.length} 项操作</span>
                          <span className="text-[var(--text-tertiary)] font-mono text-[11px] font-normal truncate">· {names}</span>
                        </summary>
                        <div className="mt-2 space-y-2">
                          {block.items.map(item => <ToolRow key={item.id} item={item} defaultOpen={expandAll} />)}
                        </div>
                      </details>
                    </TimelineNode>
                  );
                }
                if (block.kind === "error") {
                  return (
                    <TimelineNode key={block.id} dotColor="var(--status-err)">
                      <div role="alert" className="rounded-xl border border-[var(--status-err)]/40 bg-[var(--status-err)]/10 p-3 text-[13px] text-[var(--status-err)]">{block.text}</div>
                    </TimelineNode>
                  );
                }
                if (block.kind === "image") {
                  return (
                    <TimelineNode key={block.id} dotColor={theme.colorVar}>
                      <figure className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"><img src={block.dataUrl} alt="Agent 图片结果" loading="lazy" className="max-h-96 max-w-full rounded-lg object-contain" /><figcaption className="mt-1.5 text-[10.5px] text-[var(--text-tertiary)]">图片结果</figcaption></figure>
                    </TimelineNode>
                  );
                }
                return (
                  <TimelineNode key={block.id} dotColor={theme.colorVar}>
                    <article aria-label="message 记录" className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 text-[var(--text-primary)] shadow-[var(--shadow-xs)]">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-tertiary)] mb-1">OUTPUT</div>
                      <RichText text={block.text} />
                      {block.truncated && <p className="mt-2 text-xs text-[var(--text-tertiary)]">此记录内容已截断或跳过。</p>}
                    </article>
                  </TimelineNode>
                );
              })}
            </div>
          )}

          {onResolveApproval && approvals.map(approval => (
            <ApprovalCard key={approval.id} approval={approval} busy={busy} onResolve={onResolveApproval} />
          ))}

          {state.page?.sessions.length ? (
            <details className="text-xs text-[var(--text-tertiary)] pt-2">
              <summary className="cursor-pointer">会话来源</summary>
              {state.page.sessions.map(session => (
                <div key={session.id} className="mt-2 font-mono text-[11px] break-all">{session.id}<br />{session.path ?? "原生文件未找到，显示平台记录。"}</div>
              ))}
            </details>
          ) : null}
        </div>
      </div>

      {!following && (
        <Button size="sm" className="absolute bottom-4 right-5 shadow-lg rounded-full" onClick={() => { follow.current = true; setFollowing(true); if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight; }}>
          <ArrowDown size={14} />回到最新
        </Button>
      )}
    </section>
  );
}

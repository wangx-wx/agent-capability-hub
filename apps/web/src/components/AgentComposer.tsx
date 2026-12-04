import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowUp } from "lucide-react";
import { AGENT_NAMES, type AgentKind, type DiscussionMember } from "../types/agents";
import { AGENT_VISUAL_THEMES, AgentAvatar, AgentBrandIcon } from "./AgentBrandIcon";
import { Button, cn } from "./ui";

const DEFAULT_HEIGHT = 44;
const MIN_HEIGHT = 36;
const MAX_HEIGHT = 360;

export interface AgentComposerProps {
  input: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  busy: boolean;
  members: DiscussionMember[];
  hostKind: AgentKind;
  activeView: "timeline" | AgentKind;
}

export function AgentComposer({
  input,
  onChange,
  onSubmit,
  busy,
  members,
  hostKind,
  activeView,
}: AgentComposerProps) {
  const [height, setHeight] = useState<number>(DEFAULT_HEIGHT);
  const [dragging, setDragging] = useState(false);
  const dragState = useRef<{ startY: number; startHeight: number } | null>(null);

  useEffect(() => {
    if (!dragging) return;
    const handleMove = (event: PointerEvent) => {
      const current = dragState.current;
      if (!current) return;
      const delta = current.startY - event.clientY;
      const next = Math.round(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, current.startHeight + delta)));
      setHeight(next);
    };
    const handleUp = () => {
      setDragging(false);
      dragState.current = null;
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
  }, [dragging]);

  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragState.current = { startY: event.clientY, startHeight: height };
    setDragging(true);
  };

  const resetHeight = () => setHeight(DEFAULT_HEIGHT);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      onSubmit();
    }
  };

  const mentionMatch = /(?:^|\s)@([a-z]*)$/i.exec(input);
  const mentionCandidates = mentionMatch ? members.filter(item => item.kind.startsWith(mentionMatch[1].toLowerCase())) : [];
  const insertMention = (kind: AgentKind) => onChange(input.replace(/@([a-z]*)$/i, `@${kind} `));
  const appendQuickMention = (kind: AgentKind) => {
    const prefix = input && !input.endsWith(" ") ? " " : "";
    onChange(`${input}${prefix}@${kind} `);
  };

  return (
    <div className="shrink-0 px-4 pb-4 pt-2 bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)]/95 to-transparent">
      <form
        className={cn("max-w-[860px] mx-auto relative", dragging && "select-none")}
        onSubmit={event => { event.preventDefault(); onSubmit(); }}
      >
        {mentionCandidates.length > 0 && (
          <div role="listbox" aria-label="成员 @ 补全" className="absolute bottom-full left-0 mb-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-[var(--shadow-lg)] p-1.5 flex flex-wrap gap-1 z-20">
            {mentionCandidates.map(item => (
              <button key={item.id} type="button" onClick={() => insertMention(item.kind)} className="px-2.5 py-1 rounded-lg text-xs hover:bg-[var(--bg-hover)] cursor-pointer flex items-center gap-1.5">
                <AgentAvatar kind={item.kind} size="xs" />
                <span className="font-mono font-medium" style={{ color: AGENT_VISUAL_THEMES[item.kind].colorVar }}>@{item.kind}</span>
                <span className="text-[var(--text-tertiary)]">{AGENT_NAMES[item.kind]}</span>
              </button>
            ))}
          </div>
        )}

        <div className={cn(
          "rounded-2xl border bg-[var(--bg-surface)] shadow-[var(--shadow-md)] focus-within:border-[var(--primary)]/60 transition-colors overflow-hidden",
          dragging ? "border-[var(--primary)]/70" : "border-[var(--border-subtle)]",
        )}>
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="上下拖动调整输入框高度"
            title="上下拖动调整高度（双击恢复默认）"
            onPointerDown={startResize}
            onDoubleClick={resetHeight}
            className="h-2.5 flex items-center justify-center cursor-ns-resize group bg-[var(--bg-subtle)]/35 hover:bg-[var(--bg-subtle)]/70 transition-colors"
          >
            <span className={cn("w-9 h-1 rounded-full transition-colors", dragging ? "bg-[var(--primary)]" : "bg-[var(--border-strong)] group-hover:bg-[var(--primary)]/70")} />
          </div>

          <div className="px-3 py-1.5 border-b border-[var(--border-subtle)]/80 bg-[var(--bg-subtle)]/35 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-[var(--text-tertiary)]">快捷点名：</span>
              {members.map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => appendQuickMention(item.kind)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                >
                  <AgentBrandIcon kind={item.kind} size={11} />
                  <span>@{item.kind}</span>
                </button>
              ))}
            </div>
            <span className="hidden sm:inline text-[11px] text-[var(--text-tertiary)] shrink-0">⌘ ↵ 发送</span>
          </div>

          <div className="px-3.5 py-2.5 flex items-end gap-2.5">
            <textarea
              aria-label="补充要求"
              value={input}
              onChange={event => onChange(event.target.value)}
              onKeyDown={handleKeyDown}
              style={{ height: `${height}px` }}
              placeholder={activeView === "timeline" ? `输入要求或 @成员（默认交给 ${AGENT_NAMES[hostKind]}，⌘↵ 发送）…` : `给 ${AGENT_NAMES[activeView]} 发送消息（⌘↵ 发送）…`}
              className="w-full py-1.5 bg-transparent border-0 outline-none focus:ring-0 focus-visible:shadow-none resize-none flex-1 text-[13.5px] leading-6 text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] overflow-y-auto"
            />
            <Button size="sm" type="submit" variant="primary" aria-label="发送" disabled={!input.trim() || busy} className="h-[34px] px-3.5 rounded-[10px] shrink-0">
              <ArrowUp size={14} />发送
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}

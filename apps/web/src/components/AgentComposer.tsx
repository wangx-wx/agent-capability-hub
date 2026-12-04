import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowUp } from "lucide-react";
import { AGENT_NAMES, type AgentKind, type DiscussionMember } from "../types/agents";
import { AGENT_VISUAL_THEMES, AgentAvatar, AgentBrandIcon } from "./AgentBrandIcon";
import { Button, cn } from "./ui";

const WIDTH_STORAGE_KEY = "ach.composerWidth";
const DEFAULT_WIDTH = 860;
const MIN_WIDTH = 440;
const MAX_WIDTH = 1440;

function readSavedWidth(): number {
  try {
    const parsed = Number(localStorage.getItem(WIDTH_STORAGE_KEY));
    if (Number.isFinite(parsed) && parsed >= MIN_WIDTH && parsed <= MAX_WIDTH) return parsed;
  } catch { /* Ignore storage errors. */ }
  return DEFAULT_WIDTH;
}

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
  const [width, setWidth] = useState<number>(readSavedWidth);
  const [dragging, setDragging] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);
  const dragState = useRef<{ side: "left" | "right"; startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    if (!dragging) return;
    const handleMove = (event: PointerEvent) => {
      const current = dragState.current;
      if (!current) return;
      const maxAllowed = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, (dockRef.current?.clientWidth ?? MAX_WIDTH) - 32));
      const delta = current.side === "right" ? event.clientX - current.startX : current.startX - event.clientX;
      // Centered container grows symmetrically from both edges while dragging either side.
      const next = Math.round(Math.min(maxAllowed, Math.max(MIN_WIDTH, current.startWidth + delta * 2)));
      setWidth(next);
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

  useEffect(() => {
    if (dragging) return;
    try { localStorage.setItem(WIDTH_STORAGE_KEY, String(width)); } catch { /* Ignore storage errors. */ }
  }, [width, dragging]);

  const startResize = (side: "left" | "right") => (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const actualWidth = event.currentTarget.parentElement?.getBoundingClientRect().width ?? width;
    dragState.current = { side, startX: event.clientX, startWidth: actualWidth };
    setDragging(true);
  };

  const resetWidth = () => setWidth(DEFAULT_WIDTH);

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
    <div ref={dockRef} className="shrink-0 px-4 pb-4 pt-2 bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)]/95 to-transparent">
      <form
        style={{ width: `min(100%, ${width}px)` }}
        className={cn("mx-auto relative", dragging && "select-none")}
        onSubmit={event => { event.preventDefault(); onSubmit(); }}
      >
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="向左拖动调整输入框宽度"
          title="拖动调整宽度（双击恢复默认）"
          onPointerDown={startResize("left")}
          onDoubleClick={resetWidth}
          className="hidden sm:flex items-center justify-center absolute -left-2.5 top-3 bottom-3 w-3 cursor-ew-resize group z-10"
        >
          <span className={cn("w-1 h-8 rounded-full transition-colors", dragging ? "bg-[var(--primary)]" : "bg-transparent group-hover:bg-[var(--primary)]/70")} />
        </div>
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="向右拖动调整输入框宽度"
          title="拖动调整宽度（双击恢复默认）"
          onPointerDown={startResize("right")}
          onDoubleClick={resetWidth}
          className="hidden sm:flex items-center justify-center absolute -right-2.5 top-3 bottom-3 w-3 cursor-ew-resize group z-10"
        >
          <span className={cn("w-1 h-8 rounded-full transition-colors", dragging ? "bg-[var(--primary)]" : "bg-transparent group-hover:bg-[var(--primary)]/70")} />
        </div>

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
              rows={1}
              aria-label="补充要求"
              value={input}
              onChange={event => onChange(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={activeView === "timeline" ? `输入要求或 @成员（默认交给 ${AGENT_NAMES[hostKind]}，⌘↵ 发送）…` : `给 ${AGENT_NAMES[activeView]} 发送消息（⌘↵ 发送）…`}
              className="w-full min-h-[36px] max-h-[160px] py-1.5 bg-transparent border-0 outline-none focus:ring-0 focus-visible:shadow-none resize-y flex-1 text-[13.5px] leading-6 text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]"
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

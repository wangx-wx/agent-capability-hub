import { useEffect, useRef, type KeyboardEvent } from "react";
import { ArrowUp } from "lucide-react";
import { AGENT_NAMES, type AgentKind, type DiscussionMember } from "../types/agents";
import { AGENT_VISUAL_THEMES, AgentAvatar, AgentBrandIcon } from "./AgentBrandIcon";
import { Button } from "./ui";

const MIN_HEIGHT = 36;
const MAX_HEIGHT = 200;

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
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, el.scrollHeight));
    el.style.height = `${nextHeight}px`;
  }, [input]);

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
        className="max-w-[860px] mx-auto relative"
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

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-md)] focus-within:border-[var(--primary)]/60 transition-colors overflow-hidden">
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
              ref={textareaRef}
              rows={1}
              aria-label="补充要求"
              value={input}
              onChange={event => onChange(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={activeView === "timeline" ? `输入要求或 @成员（默认交给 ${AGENT_NAMES[hostKind]}，⌘↵ 发送）…` : `给 ${AGENT_NAMES[activeView]} 发送消息（⌘↵ 发送）…`}
              className="w-full min-h-[36px] max-h-[200px] py-1.5 bg-transparent border-0 outline-none focus:ring-0 focus-visible:shadow-none resize-none flex-1 text-[13.5px] leading-6 text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] overflow-y-auto"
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

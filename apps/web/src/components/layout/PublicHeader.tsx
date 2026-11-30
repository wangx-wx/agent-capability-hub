import { ArrowRight, Bot, Boxes, Sparkles, UserRound } from "lucide-react";
import type { SessionUser } from "../../types";
import { Button, ThemeToggle, cn } from "../ui";

export function PublicHeader({ active, user, onWorkspace }: { active: "skills" | "agent-discussions"; user: SessionUser | null; onWorkspace: () => void }) {
  return <header className="shrink-0 sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] backdrop-blur-xl">
    <div className="px-6 max-[768px]:px-4 min-h-16 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 py-3">
      <a href="#/skills" className="flex items-center gap-2.5 text-[var(--text-primary)] shrink-0">
        <span aria-hidden="true" style={{ background: "var(--brand-gradient)" }} className="inline-grid place-items-center h-8 w-8 rounded-[9px] text-white shadow-[var(--primary-shadow)]"><Boxes size={17} /></span>
        <span className="text-[15px] font-semibold tracking-tight">Agent Hub</span>
      </a>
      <nav role="tablist" aria-label="首页板块" className="flex gap-1 min-[641px]:mr-auto max-[640px]:order-3 max-[640px]:w-full">
        {([{ id: "skills", name: "Skills 广场", icon: Sparkles }, { id: "agent-discussions", name: "Agent 协作", icon: Bot }] as const).map(({ id, name, icon: Icon }) =>
          <a key={id} href={`#/${id}`} role="tab" aria-selected={active === id} className={cn("inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors",
            active === id ? "bg-[var(--accent-soft)] text-[var(--accent-text)]" : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]")}><Icon size={14} />{name}</a>)}
      </nav>
      <div className="flex items-center gap-2 shrink-0">
        {user && <span className="hidden min-[900px]:inline-flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)]"><UserRound size={14} />{user.username}</span>}
        <ThemeToggle className="rounded-full" />
        <Button variant="primary" size="sm" onClick={onWorkspace} className="rounded-full"><span>{user ? "进入工作台" : "登录"}</span><ArrowRight size={14} /></Button>
      </div>
    </div>
  </header>;
}

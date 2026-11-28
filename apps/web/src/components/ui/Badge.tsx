import type { ReactNode } from "react";
import { cn } from "./cn";

export type BadgeTone = "ok" | "warn" | "err" | "info" | "neutral";

const TONE_CLASSES: Record<BadgeTone, string> = {
  ok: "bg-[var(--status-ok-bg)] text-[var(--status-ok)] border-[var(--status-ok-border)]",
  warn: "bg-[var(--status-warn-bg)] text-[var(--status-warn)] border-[var(--status-warn-border)]",
  err: "bg-[var(--status-err-bg)] text-[var(--status-err)] border-[var(--status-err-border)]",
  info: "bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--accent-border)]",
  neutral: "bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-subtle)]",
};

export interface BadgeProps {
  tone?: BadgeTone;
  dot?: boolean;
  pulse?: boolean;
  mono?: boolean;
  title?: string;
  className?: string;
  children: ReactNode;
}

/** Pill status badge supporting optional status dot and breathing pulse. */
export function Badge({
  tone = "neutral",
  dot = false,
  pulse = false,
  mono = false,
  title,
  className,
  children,
}: BadgeProps) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1.5 min-h-[22px] px-2.5 py-0.5 rounded-full border text-[12px] font-medium leading-none whitespace-nowrap",
        mono && "font-mono text-[11px] tabular-nums",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={cn("h-1.5 w-1.5 rounded-full bg-current shrink-0", pulse && "ach-pulse")}
        />
      )}
      {children}
    </span>
  );
}

/** Compact neutral tag pill for role chips and parameter metadata. */
export function Tag({
  mono = false,
  className,
  children,
}: {
  mono?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center h-5 px-2 rounded-[var(--radius-xs)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] text-[12px] font-medium whitespace-nowrap",
        mono && "font-mono text-[11px]",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Empty state container with icon, title, description, and optional primary CTA. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center gap-2.5 px-6 py-12 rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-dashed border-[var(--border-strong)]",
        className,
      )}
    >
      {icon && (
        <div className="inline-grid place-items-center h-10 w-10 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
          {icon}
        </div>
      )}
      <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">{title}</h3>
      {description && <p className="text-[13px] text-[var(--text-secondary)] max-w-md">{description}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

/** Loading placeholder skeleton block. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-[var(--radius-sm)] bg-[var(--bg-hover)]", className)}
    />
  );
}

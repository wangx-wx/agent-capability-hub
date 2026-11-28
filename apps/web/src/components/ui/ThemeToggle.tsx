import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type ThemePreference } from "../../hooks/useTheme";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./DropdownMenu";
import { cn } from "./cn";

const OPTIONS: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
  { value: "light", label: "浅色模式", icon: Sun },
  { value: "dark", label: "深色模式", icon: Moon },
  { value: "system", label: "跟随系统", icon: Monitor },
];

/** Compact theme switcher supporting Light, Dark, and System modes. */
export function ThemeToggle({ className }: { className?: string }) {
  const { preference, resolvedTheme, setPreference } = useTheme();
  const ActiveIcon = preference === "system" ? Monitor : resolvedTheme === "dark" ? Moon : Sun;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="切换主题"
          title="切换外观主题"
          className={cn(
            "inline-grid place-items-center h-9 w-9 rounded-[var(--radius-sm)] border border-[var(--border-subtle)]",
            "bg-[var(--bg-surface)] text-[var(--text-secondary)] shadow-[var(--shadow-xs)]",
            "hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]",
            "transition-colors cursor-pointer shrink-0",
            className,
          )}
        >
          <ActiveIcon size={15} strokeWidth={1.75} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[148px]">
        {OPTIONS.map(({ value, label, icon: Icon }) => {
          const selected = preference === value;
          return (
            <DropdownMenuItem
              key={value}
              onSelect={() => setPreference(value)}
              className="justify-between"
            >
              <span className="inline-flex items-center gap-2">
                <Icon
                  size={14}
                  strokeWidth={1.75}
                  className={selected ? "text-[var(--accent)]" : "text-[var(--text-tertiary)]"}
                />
                <span className={selected ? "font-medium text-[var(--accent-text)]" : undefined}>
                  {label}
                </span>
              </span>
              {selected && <Check size={14} strokeWidth={2} className="text-[var(--accent)]" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

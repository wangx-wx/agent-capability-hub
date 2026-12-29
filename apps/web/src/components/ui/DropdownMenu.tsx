import type { ReactNode } from "react";
import * as DropdownPrimitive from "@radix-ui/react-dropdown-menu";
import { cn } from "./cn";

export const DropdownMenu = DropdownPrimitive.Root;
export const DropdownMenuTrigger = DropdownPrimitive.Trigger;
export const DropdownMenuSeparator = () => (
  <DropdownPrimitive.Separator className="my-1 h-px bg-[var(--border-subtle)]" />
);

export function DropdownMenuContent({
  align = "end",
  sideOffset = 6,
  className,
  children,
}: {
  align?: "start" | "center" | "end";
  sideOffset?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <DropdownPrimitive.Portal>
      <DropdownPrimitive.Content
        align={align}
        sideOffset={sideOffset}
        className={cn(
          "z-[70] min-w-[176px] rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-md)]",
          "text-[13px] text-[var(--text-primary)] outline-none",
          "origin-[var(--radix-dropdown-menu-content-transform-origin)] ach-popover",
          className,
        )}
      >
        {children}
      </DropdownPrimitive.Content>
    </DropdownPrimitive.Portal>
  );
}

export function DropdownMenuItem({
  danger = false,
  disabled = false,
  onSelect,
  className,
  children,
}: {
  danger?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <DropdownPrimitive.Item
      disabled={disabled}
      onSelect={onSelect}
      className={cn(
        "flex items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] select-none cursor-pointer outline-none transition-colors duration-150",
        danger
          ? "text-[var(--status-err)] data-[highlighted]:bg-[var(--status-err-bg)]"
          : "text-[var(--text-primary)] data-[highlighted]:bg-[var(--bg-subtle)]",
        "data-[disabled]:opacity-45 data-[disabled]:cursor-not-allowed",
        className,
      )}
    >
      {children}
    </DropdownPrimitive.Item>
  );
}

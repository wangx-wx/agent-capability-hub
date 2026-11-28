import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--primary)] text-[var(--primary-fg)] border border-transparent hover:bg-[var(--primary-hover)] shadow-[var(--primary-shadow)]",
  secondary:
    "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] shadow-[var(--shadow-xs)]",
  ghost:
    "bg-transparent text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
  danger:
    "bg-[var(--danger-solid)] text-white border border-transparent hover:bg-[var(--danger-solid-hover)] shadow-[var(--shadow-xs)]",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-[30px] px-2.5 text-[12px] gap-1.5 rounded-[var(--radius-sm)]",
  md: "h-9 px-3.5 text-[13px] gap-2 rounded-[var(--radius-sm)]",
  lg: "h-10 px-4 text-[14px] gap-2 rounded-[var(--radius-sm)]",
};

const ICON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-[30px] w-[30px] rounded-[var(--radius-sm)]",
  md: "h-9 w-9 rounded-[var(--radius-sm)]",
  lg: "h-10 w-10 rounded-[var(--radius-sm)]",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: ReactNode;
}

/** Standard console button with fixed 30/36/40px scale and built-in loading state. */
export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  disabled,
  type = "button",
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center font-medium whitespace-nowrap select-none cursor-pointer",
        "transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out",
        "active:enabled:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 size={size === "sm" ? 14 : 16} strokeWidth={1.75} className="animate-spin shrink-0" />}
      {children}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  "aria-label": string;
  children: ReactNode;
}

/** Square icon-only button matching the 30/36/40px vertical grid. */
export function IconButton({
  variant = "secondary",
  size = "md",
  loading = false,
  disabled,
  type = "button",
  className,
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-grid place-items-center shrink-0 select-none cursor-pointer",
        "transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out",
        "active:enabled:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed",
        VARIANT_CLASSES[variant],
        ICON_SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 size={size === "sm" ? 14 : 16} strokeWidth={1.75} className="animate-spin" /> : children}
    </button>
  );
}

import type { ReactNode } from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { cn } from "./cn";

export const TooltipProvider = TooltipPrimitive.Provider;

export function Tooltip({
  content,
  children,
  className,
}: {
  content: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <TooltipPrimitive.Root delayDuration={250}>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          sideOffset={6}
          className={cn(
            "z-[75] max-w-xs rounded-[var(--radius-sm)] bg-[var(--bg-tooltip)] px-2.5 py-1.5 text-[12px] text-[var(--text-on-tooltip)] shadow-[var(--shadow-md)] leading-snug",
            "origin-[var(--radix-tooltip-content-transform-origin)] ach-tooltip",
            className,
          )}
        >
          {content}
          <TooltipPrimitive.Arrow className="fill-[var(--bg-tooltip)]" />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

import { Toaster as SonnerToaster } from "sonner";
import { useTheme } from "../../hooks/useTheme";

/** Root-mounted toast container synced with active light/dark theme. */
export function Toaster() {
  const { resolvedTheme } = useTheme();
  return (
    <SonnerToaster
      theme={resolvedTheme}
      position="bottom-right"
      visibleToasts={1}
      closeButton
      duration={3000}
      toastOptions={{
        classNames: {
          toast:
            "!bg-[var(--bg-elevated)] !border !border-[var(--border-subtle)] !text-[var(--text-primary)] !shadow-[var(--shadow-md)] !rounded-[var(--radius-md)] text-[13px] font-sans",
          description: "!text-[var(--text-secondary)] text-[12px]",
          closeButton:
            "!bg-[var(--bg-elevated)] !border !border-[var(--border-subtle)] !text-[var(--text-secondary)] hover:!text-[var(--text-primary)]",
        },
      }}
    />
  );
}

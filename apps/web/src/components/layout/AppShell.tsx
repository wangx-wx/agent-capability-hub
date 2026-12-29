import { useState, type ReactNode } from "react";
import {
  Boxes,
  ChevronDown,
  ChevronRight,
  GitBranch,
  KeyRound,
  LayoutGrid,
  Lock,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Server,
  Shield,
  Sparkles,
  UserRound,
  Users,
  X,
} from "lucide-react";
import type { HealthState } from "../../hooks/useHealth";
import type { SessionUser, ViewId } from "../../types";
import {
  Badge,
  Drawer,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
  ThemeToggle,
  Tooltip,
  cn,
} from "../ui";

interface NavItem {
  id: ViewId;
  label: string;
  icon: typeof LayoutGrid;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

export interface AppShellProps {
  user: SessionUser;
  view: ViewId;
  health: HealthState;
  error: string;
  breadcrumbs?: BreadcrumbItem[];
  onSelectView: (view: ViewId) => void;
  onClearError: () => void;
  onOpenPasswordModal: () => void;
  onLogout: () => void;
  children: ReactNode;
}

function SidebarContent({
  navGroups,
  view,
  health,
  collapsed = false,
  onToggleCollapse,
  onSelect,
}: {
  navGroups: NavGroup[];
  view: ViewId;
  health: HealthState;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onSelect: (id: ViewId) => void;
}) {
  const dotClass =
    health.status === "ok" && health.database === "ok"
      ? "bg-[#15803D]"
      : health.status === "loading"
        ? "bg-[#B45309] ach-pulse"
        : "bg-[#B91C1C]";
  const healthLabel =
    health.status === "ok" && health.database === "ok"
      ? "SQLite 实例 · 正常"
      : health.status === "loading"
        ? "正在检查实例…"
        : "实例连接异常";

  return (
    <div className="flex flex-col h-full">
      <div
        className={cn(
          "flex items-center pb-4 border-b border-[var(--border-subtle)]/80 transition-[padding,gap] duration-200 ease-[var(--ease-standard)]",
          collapsed ? "justify-center px-0 gap-0" : "gap-2.5 px-2",
        )}
      >
        <span
          aria-hidden="true"
          style={{ background: "var(--brand-gradient)" }}
          className="inline-grid place-items-center h-8 w-8 rounded-[9px] text-white shadow-[var(--primary-shadow)] shrink-0 transition-transform duration-200 hover:scale-[1.03]"
        >
          <Boxes size={18} strokeWidth={1.75} />
        </span>
        <div
          aria-hidden={collapsed}
          className={cn(
            "min-w-0 overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-200 ease-[var(--ease-standard)]",
            collapsed ? "max-w-0 opacity-0 pointer-events-none" : "max-w-[160px] flex-1 opacity-100",
          )}
        >
          <div className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)] leading-tight">
            Agent Hub
          </div>
          <div className="text-[12px] text-[var(--text-tertiary)] leading-tight">能力中台</div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 flex flex-col gap-4" aria-label="主导航">
        {navGroups.map((group) => (
          <div key={group.title} className="flex flex-col gap-1">
            <div
              aria-hidden={collapsed}
              className={cn(
                "px-2.5 text-[11px] font-medium tracking-wide text-[var(--text-tertiary)] overflow-hidden whitespace-nowrap",
                "transition-[max-height,opacity,padding] duration-200 ease-[var(--ease-standard)]",
                collapsed ? "max-h-0 opacity-0 pb-0" : "max-h-6 opacity-100 pb-1",
              )}
            >
              {group.title}
            </div>
            <div className="flex flex-col gap-0.5">
              {group.items.map(({ id, label, icon: Icon }) => {
                const active = view === id;
                return (
                  <Tooltip key={id} content={label}>
                    <button
                      type="button"
                      aria-label={label}
                      aria-current={active ? "page" : undefined}
                      onClick={() => onSelect(id)}
                      className={cn(
                        "group/nav w-full h-10 flex items-center rounded-[10px] text-[13px] font-medium text-left cursor-pointer",
                        "transition-[background-color,color,box-shadow,padding,gap] duration-150 ease-[var(--ease-standard)]",
                        collapsed ? "justify-center px-0 gap-0" : "gap-2.5 px-2",
                        active
                          ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-xs)] ring-1 ring-[var(--border-subtle)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]/65 hover:text-[var(--text-primary)]",
                      )}
                    >
                      <span
                        className={cn(
                          "inline-grid place-items-center h-6 w-6 rounded-[7px] shrink-0 transition-[background-color,color,border-color,box-shadow] duration-150",
                          active
                            ? "bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent-border)]/70"
                            : "text-[var(--text-tertiary)] group-hover/nav:text-[var(--text-primary)]",
                        )}
                      >
                        <Icon size={15} strokeWidth={1.8} />
                      </span>
                      <span
                        aria-hidden={collapsed}
                        className={cn(
                          "truncate transition-[max-width,opacity] duration-200 ease-[var(--ease-standard)]",
                          collapsed ? "max-w-0 opacity-0" : "max-w-[140px] flex-1 opacity-100",
                        )}
                      >
                        {label}
                      </span>
                      {!collapsed && (
                        <ChevronRight
                          size={14}
                          strokeWidth={1.75}
                          aria-hidden="true"
                          className={cn(
                            "shrink-0 text-[var(--text-tertiary)] transition-[opacity,transform] duration-150 ease-out",
                            active
                              ? "opacity-75 translate-x-0"
                              : "opacity-0 -translate-x-0.5 group-hover/nav:opacity-55 group-hover/nav:translate-x-0",
                          )}
                        />
                      )}
                    </button>
                  </Tooltip>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div
        className={cn(
          "pt-3 border-t border-[var(--border-subtle)]/80 flex text-[12px] text-[var(--text-secondary)] transition-[padding,gap] duration-200",
          collapsed ? "flex-col items-center gap-2" : "items-center justify-between gap-2 px-2",
        )}
      >
        <div className={cn("flex items-center", collapsed ? "justify-center" : "min-w-0 gap-2")}>
          <span aria-hidden="true" className={cn("h-2 w-2 rounded-full shrink-0", dotClass)} />
          <span
            aria-hidden={collapsed}
            className={cn(
              "truncate transition-[max-width,opacity] duration-200 ease-[var(--ease-standard)]",
              collapsed ? "max-w-0 opacity-0" : "max-w-[140px] opacity-100",
            )}
          >
            {healthLabel}
          </span>
        </div>
        {onToggleCollapse && (
          <IconButton
            size="sm"
            variant="ghost"
            aria-label={collapsed ? "展开侧栏" : "收起侧栏"}
            aria-expanded={!collapsed}
            onClick={onToggleCollapse}
          >
            {collapsed ? <PanelLeftOpen size={16} strokeWidth={1.75} /> : <PanelLeftClose size={16} strokeWidth={1.75} />}
          </IconButton>
        )}
      </div>
    </div>
  );
}

/** Responsive workspace shell with sticky sidebar, mobile drawer nav, topbar, and account menu. */
export function AppShell({
  user,
  view,
  health,
  error,
  breadcrumbs,
  onSelectView,
  onClearError,
  onOpenPasswordModal,
  onLogout,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const toggleSidebar = () => setSidebarCollapsed((current) => !current);

  const navGroups: NavGroup[] = user.isAdmin
    ? [
        {
          title: "工作区",
          items: [{ id: "overview", label: "概览", icon: LayoutGrid }],
        },
        {
          title: "能力接入",
          items: [
            { id: "services", label: "MCP 服务", icon: Server },
            { id: "skill-sources", label: "Skills 来源", icon: GitBranch },
            { id: "audit", label: "调用审计", icon: ScrollText },
            { id: "skills", label: "Skills 广场", icon: Sparkles },
          ],
        },
        {
          title: "访问控制",
          items: [
            { id: "users", label: "用户", icon: Users },
            { id: "roles", label: "角色与授权", icon: Shield },
            { id: "keys", label: "API Keys", icon: KeyRound },
          ],
        },
      ]
    : [
        {
          title: "工作区",
          items: [
            { id: "overview", label: "概览", icon: LayoutGrid },
            { id: "keys", label: "API Keys", icon: KeyRound },
          ],
        },
        {
          title: "能力接入",
          items: [
            { id: "services", label: "MCP 服务", icon: Server },
            { id: "audit", label: "调用审计", icon: ScrollText },
            { id: "skills", label: "Skills 广场", icon: Sparkles },
          ],
        },
      ];

  const allItems = navGroups.flatMap((group) => group.items);
  const currentLabel = allItems.find((item) => item.id === view)?.label ?? "概览";
  const trail = breadcrumbs ?? [
    { label: "控制台", onClick: () => onSelectView("overview") },
    { label: currentLabel },
  ];

  const handleSelect = (nextView: ViewId) => {
    setMobileOpen(false);
    onSelectView(nextView);
  };

  return (
    <div className="ach-workspace-canvas min-h-screen flex text-[var(--text-primary)]">
      <aside
        className={cn(
          "hidden min-[769px]:flex flex-col shrink-0 sticky top-0 h-screen bg-transparent px-3 py-4 overflow-hidden",
          "transition-[width] duration-200 ease-[var(--ease-standard)]",
          sidebarCollapsed ? "w-[72px]" : "w-[232px]",
        )}
      >
        <SidebarContent navGroups={navGroups} view={view} health={health} collapsed={sidebarCollapsed} onToggleCollapse={toggleSidebar} onSelect={handleSelect} />
      </aside>

      <Drawer
        open={mobileOpen}
        onOpenChange={setMobileOpen}
        side="left"
        size="sm"
        title="工作区导航"
        className="px-4 py-4"
      >
        <SidebarContent navGroups={navGroups} view={view} health={health} onSelect={handleSelect} />
      </Drawer>

      <div
        className={cn(
          "flex-1 min-w-0 flex flex-col",
          "min-[769px]:my-2 min-[769px]:mr-2 min-[769px]:rounded-[14px]",
          "min-[769px]:bg-[var(--inset-surface)] min-[769px]:backdrop-blur-md",
          "min-[769px]:ring-1 min-[769px]:ring-[var(--inset-ring)] min-[769px]:shadow-[var(--inset-shadow)]",
        )}
      >
        <header className="h-[52px] sticky top-0 z-30 flex items-center justify-between gap-4 px-8 max-[768px]:px-4 bg-[var(--inset-topbar)] backdrop-blur-md border-b border-[var(--border-subtle)]/80 min-[769px]:rounded-t-[14px]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex min-[769px]:hidden">
              <IconButton
                size="sm"
                variant="secondary"
                aria-label="打开导航"
                onClick={() => setMobileOpen(true)}
              >
                <Menu size={16} strokeWidth={1.75} />
              </IconButton>
            </span>

            <nav aria-label="面包屑" className="flex items-center gap-2 text-[13px] min-w-0">
              {trail.map((item, index) => {
                const isLast = index === trail.length - 1;
                return (
                  <span key={`${item.label}-${index}`} className="inline-flex items-center gap-2 min-w-0">
                    {index > 0 && <span className="text-[#CBD2DF]">/</span>}
                    {item.onClick && !isLast ? (
                      <button
                        type="button"
                        onClick={item.onClick}
                        className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors truncate cursor-pointer"
                      >
                        {item.label}
                      </button>
                    ) : (
                      <span
                        className={cn(
                          "truncate",
                          isLast ? "font-medium text-[var(--text-primary)]" : "text-[var(--text-secondary)]",
                        )}
                      >
                        {item.label}
                      </span>
                    )}
                  </span>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Badge tone={user.isAdmin ? "info" : "neutral"} className="max-[768px]:hidden">
              {user.isAdmin ? "管理员" : "普通用户"}
            </Badge>

            <ThemeToggle />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="账号菜单"
                  className="group inline-flex items-center gap-2 h-9 px-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-primary)] shadow-[var(--shadow-xs)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                >
                  <UserRound size={15} strokeWidth={1.75} className="text-[var(--text-secondary)]" />
                  <span className="max-w-[140px] truncate">{user.username}</span>
                  <ChevronDown size={14} strokeWidth={1.75} className="text-[var(--text-tertiary)] transition-transform duration-200 ease-out group-data-[state=open]:rotate-180" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={onOpenPasswordModal}>
                  <Lock size={14} strokeWidth={1.75} />
                  <span>修改密码</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem danger onSelect={onLogout}>
                  <LogOut size={14} strokeWidth={1.75} />
                  <span>退出</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-8 pt-6 pb-14 max-[768px]:px-4 max-[768px]:pt-4 max-[768px]:pb-10">
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-center justify-between gap-3 px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--status-err-border)] bg-[var(--status-err-bg)] text-[var(--status-err)] text-[13px]"
            >
              <span>{error}</span>
              <button
                type="button"
                aria-label="关闭提示"
                onClick={onClearError}
                className="inline-grid place-items-center h-6 w-6 rounded hover:bg-[#FEE2E2] cursor-pointer"
              >
                <X size={14} strokeWidth={1.75} />
              </button>
            </div>
          )}

          <div key={view} className="ach-page-in">{children}</div>
        </main>
      </div>
    </div>
  );
}

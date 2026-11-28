import { useId, useMemo, useState, type FormEvent } from "react";
import { Plus, RefreshCw, Shield, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { api, errorMessage } from "../lib/api";
import { useRoleManager } from "../hooks/useRoleManager";
import { PageHeader } from "../components/layout/PageHeader";
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Modal,
  SearchInput,
  SegmentedControl,
  Skeleton,
  Switch,
  cn,
} from "../components/ui";
import { RoleGrantTree, type GrantTab } from "../components/domain/RoleGrantTree";
import type { Role } from "../types";

export function RolesPage({ setError: _setError }: { setError?: (error: string) => void }) {
  const manager = useRoleManager();
  const [roleSearch, setRoleSearch] = useState("");
  const [toolSearch, setToolSearch] = useState("");
  const [onlyGranted, setOnlyGranted] = useState(false);
  const [activeTab, setActiveTab] = useState<GrantTab>("mcp");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const [createOpen, setCreateOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
  const [createError, setCreateError] = useState("");
  const [creating, setCreating] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pendingAction, setPendingAction] = useState<{ label: string; run: () => void } | null>(null);
  const newRoleInputId = useId();

  const guardDirty = (label: string, run: () => void) => {
    if (manager.dirtyCount > 0) {
      setPendingAction({ label, run });
      return;
    }
    run();
  };

  const selectedRole = useMemo(
    () => manager.roles.find((role) => role.id === manager.selectedRoleId) ?? null,
    [manager.roles, manager.selectedRoleId],
  );

  const visibleRoles = useMemo(() => {
    const q = roleSearch.trim().toLowerCase();
    return q ? manager.roles.filter((role) => role.name.toLowerCase().includes(q)) : manager.roles;
  }, [manager.roles, roleSearch]);

  const { mcpCount, skillCount } = useMemo(() => {
    let skills = 0;
    for (const res of manager.resources) {
      if (res.type === "skill") skills += 1;
    }
    return { mcpCount: manager.services.length, skillCount: skills };
  }, [manager.services.length, manager.resources]);

  const createRole = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = newRoleName.trim();
    if (!trimmed) {
      setCreateError("请输入角色名称");
      return;
    }
    setCreating(true);
    setCreateError("");
    try {
      const result = await api<{ role: Role }>("/api/admin/roles", {
        method: "POST",
        body: JSON.stringify({ name: trimmed }),
      });
      setNewRoleName("");
      setCreateOpen(false);
      toast.success(`已创建角色 ${result.role.name}`);
      await manager.loadAll(result.role.id);
    } catch (reason) {
      setCreateError(errorMessage(reason));
    } finally {
      setCreating(false);
    }
  };

  const confirmDeleteRole = async () => {
    if (!selectedRole) return;
    setDeleting(true);
    try {
      await api<void>(`/api/admin/roles/${selectedRole.id}`, { method: "DELETE" });
      toast.success(`已删除角色 ${selectedRole.name}`);
      setDeleteOpen(false);
      manager.setSelectedRoleId("");
      await manager.loadAll();
    } catch (reason) {
      toast.error(errorMessage(reason));
    } finally {
      setDeleting(false);
    }
  };

  const allExpanded = manager.services.every((service) => expandedIds[service.id] ?? true);
  const toggleAllExpanded = () => {
    const nextValue = !allExpanded;
    const next: Record<string, boolean> = {};
    for (const service of manager.services) next[service.id] = nextValue;
    setExpandedIds(next);
  };

  return (
    <section className="flex flex-col">
      <PageHeader
        title="角色与授权"
        description="按服务与工具粒度分配角色访问权限；多角色取并集，未授权资源默认隐藏并拒绝调用。"
        actions={
          <>
            <Button
              variant="secondary"
              disabled={manager.refreshingPage}
              onClick={() =>
                guardDirty("刷新将丢失尚未保存的授权更改", () => {
                  void manager.loadAll(manager.selectedRoleId);
                  if (manager.selectedRoleId) void manager.loadGrants(manager.selectedRoleId);
                })
              }
              aria-label="刷新角色"
            >
              <RefreshCw
                size={14}
                strokeWidth={1.75}
                className={cn(manager.refreshingPage && "animate-spin")}
              />
              <span>刷新</span>
            </Button>
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus size={14} strokeWidth={1.75} />
              <span>新建角色</span>
            </Button>
          </>
        }
      />

      {manager.pageError ? (
        <EmptyState
          title="无法加载角色与授权数据"
          description={manager.pageError}
          action={
            <Button variant="primary" onClick={() => void manager.loadAll(manager.selectedRoleId)}>
              重试
            </Button>
          }
        />
      ) : manager.loadingPage ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : manager.roles.length === 0 ? (
        <EmptyState
          icon={<Shield size={20} strokeWidth={1.75} />}
          title="尚未创建自定义角色"
          description="创建角色后即可按工具粒度配置访问策略，并在用户管理页分配给普通用户。"
          action={
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus size={14} strokeWidth={1.75} />
              <span>创建第一个角色</span>
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-4 pb-20">
          {/* Top horizontal role switcher bar */}
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-[var(--shadow-xs)] flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-medium text-[var(--text-tertiary)]">选择角色</span>
                <Badge tone="neutral" mono>
                  共 {manager.roles.length} 个
                </Badge>
                {selectedRole && (
                  <>
                    <span className="text-[#CBD2DF]" aria-hidden="true">|</span>
                    <Badge tone="info" mono>
                      已选 {manager.draftGrants.length} 项授权
                    </Badge>
                    {(selectedRole.userCount ?? 0) > 0 && (
                      <Badge tone="neutral">
                        <Users size={12} strokeWidth={1.75} />
                        <span>已分配 {selectedRole.userCount} 人</span>
                      </Badge>
                    )}
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {manager.roles.length > 4 && (
                  <SearchInput
                    value={roleSearch}
                    onValueChange={setRoleSearch}
                    placeholder="筛选角色…"
                    className="w-44 max-[640px]:w-full"
                  />
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!selectedRole}
                  className="text-[var(--status-err)] hover:bg-[var(--status-err-bg)] hover:text-[var(--status-err)]"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 size={14} strokeWidth={1.75} />
                  <span>删除角色</span>
                </Button>
              </div>
            </div>

            <nav className="flex flex-wrap items-center gap-2" aria-label="角色列表">
              {visibleRoles.map((role) => {
                const active = manager.selectedRoleId === role.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      if (role.id !== manager.selectedRoleId) {
                        guardDirty(`切换至角色「${role.name}」将丢失尚未保存的修改`, () =>
                          manager.setSelectedRoleId(role.id),
                        );
                      }
                    }}
                    className={cn(
                      "inline-flex items-center gap-2 px-3.5 py-2 rounded-[var(--radius-sm)] border text-left cursor-pointer transition-all duration-150",
                      active
                        ? "bg-[var(--primary)] border-transparent text-[var(--primary-fg)] shadow-[var(--primary-shadow)]"
                        : "bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)]",
                    )}
                  >
                    <Shield
                      size={14}
                      strokeWidth={1.75}
                      className={cn("shrink-0", active ? "text-white/85" : "text-[var(--text-secondary)]")}
                    />
                    <span className="text-[13px] font-medium max-w-[200px] truncate">{role.name}</span>
                    <span
                      className={cn(
                        "font-mono text-[11px] tabular-nums px-1.5 py-0.5 rounded-[4px]",
                        active
                          ? "bg-[var(--bg-surface)]/15 text-white/90"
                          : "bg-[var(--bg-surface)] text-[var(--text-tertiary)] border border-[var(--border-subtle)]",
                      )}
                    >
                      {role.grantCount ?? 0} 项 · {role.userCount ?? 0} 人
                    </span>
                  </button>
                );
              })}
              {visibleRoles.length === 0 && (
                <span className="py-1.5 text-[12px] text-[var(--text-tertiary)]">无匹配角色</span>
              )}
            </nav>
          </div>

          {/* Unified full-width authorization toolbar with tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <SegmentedControl<GrantTab>
                aria-label="授权资源分类"
                value={activeTab}
                onValueChange={setActiveTab}
                options={[
                  { value: "mcp", label: "MCP 服务与工具", count: mcpCount },
                  { value: "skills", label: "Agent Skills", count: skillCount },
                ]}
              />
              <SearchInput
                value={toolSearch}
                onValueChange={setToolSearch}
                placeholder={activeTab === "mcp" ? "搜索服务或工具…" : "搜索技能名称或描述…"}
                className="w-64 max-[768px]:w-full"
              />
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <Switch
                  checked={onlyGranted}
                  aria-label="仅看已授权"
                  onCheckedChange={setOnlyGranted}
                />
                <span className="text-[12px] text-[var(--text-secondary)]">仅看已授权</span>
              </label>
            </div>

            {activeTab === "mcp" && manager.services.length > 0 && (
              <Button size="sm" variant="secondary" onClick={toggleAllExpanded}>
                {allExpanded ? "全部折叠" : "全部展开"}
              </Button>
            )}
          </div>

          {manager.grantsError ? (
            <EmptyState
              title="加载角色授权失败"
              description={manager.grantsError}
              action={
                <Button
                  variant="primary"
                  onClick={() => void manager.loadGrants(manager.selectedRoleId)}
                >
                  重试
                </Button>
              }
            />
          ) : manager.loadingGrants ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : (
            <RoleGrantTree
              tab={activeTab}
              services={manager.services}
              resources={manager.resources}
              grants={manager.draftGrants}
              toolSearch={toolSearch}
              onlyGranted={onlyGranted}
              expandedIds={expandedIds}
              onToggleExpand={(id) =>
                setExpandedIds((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }))
              }
              onChangeGrants={manager.setDraftGrants}
            />
          )}

          {manager.dirtyCount > 0 && (
            <div className="sticky bottom-4 z-20 rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--bg-elevated)] backdrop-blur px-4 py-3 shadow-[var(--shadow-md)] flex flex-wrap items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-[var(--text-primary)] tabular-nums">
                {selectedRole ? `角色「${selectedRole.name}」有 ` : "有 "}
                {manager.dirtyCount} 项未保存更改
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  disabled={manager.saving}
                  onClick={() => manager.setDraftGrants(manager.savedGrants)}
                >
                  撤销
                </Button>
                <Button
                  variant="primary"
                  loading={manager.saving}
                  onClick={() => void manager.saveGrants()}
                >
                  {manager.saving ? "保存中…" : "保存授权"}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      <Modal
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setNewRoleName("");
            setCreateError("");
          }
        }}
        title="新建角色"
        description="创建后可在下方授权工作区中按服务、工具或受限技能精确授权。"
        size="sm"
        busy={creating}
        footer={
          <>
            <Button variant="secondary" disabled={creating} onClick={() => setCreateOpen(false)}>
              取消
            </Button>
            <Button type="submit" form="create-role-form" variant="primary" loading={creating}>
              创建角色
            </Button>
          </>
        }
      >
        <form id="create-role-form" onSubmit={(e) => void createRole(e)}>
          <Field label="角色名称" htmlFor={newRoleInputId} required error={createError || undefined}>
            <Input
              id={newRoleInputId}
              autoFocus
              value={newRoleName}
              placeholder="例如：数据分析员"
              onChange={(event) => {
                setNewRoleName(event.target.value);
                if (createError) setCreateError("");
              }}
              required
            />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        tone="danger"
        title="删除角色"
        description={
          (selectedRole?.userCount ?? 0) > 0
            ? `该角色当前仍分配给 ${selectedRole?.userCount} 名用户，无法直接删除，请先在「用户」页面移除关联。`
            : "删除角色将永久清空其关联的资源授权配置。"
        }
        entity={selectedRole?.name}
        confirmLabel="确认删除"
        busy={deleting}
        onConfirm={confirmDeleteRole}
      />

      <ConfirmDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null);
        }}
        tone="warning"
        title="放弃未保存的授权更改？"
        description={pendingAction?.label}
        confirmLabel="继续"
        onConfirm={() => {
          const run = pendingAction?.run;
          setPendingAction(null);
          run?.();
        }}
      />
    </section>
  );
}

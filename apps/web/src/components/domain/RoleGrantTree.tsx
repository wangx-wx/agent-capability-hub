import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Lock, Sparkles } from "lucide-react";
import { connectionKindLabels, type Resource, type Service } from "../../types";
import { Badge, Button, EmptyState, Switch, Tooltip, cn } from "../ui";

export type GrantTab = "mcp" | "skills";

export interface RoleGrantTreeProps {
  tab: GrantTab;
  services: Service[];
  resources: Resource[];
  grants: string[];
  toolSearch: string;
  onlyGranted: boolean;
  expandedIds: Record<string, boolean>;
  onToggleExpand: (serviceId: string) => void;
  onChangeGrants: (nextGrants: string[]) => void;
}

/** Tabbed authorization workspace for MCP services/tools and Agent Skills. */
export function RoleGrantTree({
  tab,
  services,
  resources,
  grants,
  toolSearch,
  onlyGranted,
  expandedIds,
  onToggleExpand,
  onChangeGrants,
}: RoleGrantTreeProps) {
  const [publicSkillsOpen, setPublicSkillsOpen] = useState(true);

  const grantSet = useMemo(() => new Set(grants), [grants]);
  const q = toolSearch.trim().toLowerCase();

  const { serviceGroups, restrictedSkills, publicSkills } = useMemo(() => {
    const toolsByService = new Map<string, Resource[]>();
    const restricted: Resource[] = [];
    const pub: Resource[] = [];

    for (const res of resources) {
      if (res.type === "tool" && res.parentId) {
        const list = toolsByService.get(res.parentId) ?? [];
        list.push(res);
        toolsByService.set(res.parentId, list);
      } else if (res.type === "skill") {
        if (res.visibility === "public") pub.push(res);
        else restricted.push(res);
      }
    }

    const groups = services
      .map((service) => {
        const allTools = toolsByService.get(service.id) ?? [];
        const visibleTools = allTools.filter((tool) => {
          if (onlyGranted && !grantSet.has(tool.id)) return false;
          if (q && !tool.name.toLowerCase().includes(q) && !tool.description.toLowerCase().includes(q)) {
            return false;
          }
          return true;
        });
        const grantedToolCount = allTools.filter((tool) => grantSet.has(tool.id)).length;
        const serviceMatch = !q || service.name.toLowerCase().includes(q) || service.namespace.toLowerCase().includes(q);
        const matchesFilter =
          visibleTools.length > 0 ||
          (!onlyGranted && serviceMatch) ||
          (onlyGranted && grantSet.has(service.id));

        return {
          service,
          allTools,
          visibleTools,
          grantedToolCount,
          matchesFilter,
        };
      })
      .filter((group) => group.matchesFilter);

    const filterSkill = (skill: Resource) =>
      (!onlyGranted || skill.visibility === "public" || grantSet.has(skill.id)) &&
      (!q || skill.name.toLowerCase().includes(q) || skill.description.toLowerCase().includes(q));

    return {
      serviceGroups: groups,
      restrictedSkills: restricted.filter(filterSkill),
      publicSkills: pub.filter(filterSkill),
    };
  }, [services, resources, grantSet, onlyGranted, q]);

  const toggleTool = (serviceId: string, serviceTools: Resource[], toolId: string) => {
    const next = new Set(grantSet);
    if (next.has(toolId)) {
      next.delete(toolId);
      const remainingTools = serviceTools.some((t) => next.has(t.id));
      if (!remainingTools) {
        next.delete(serviceId);
      }
    } else {
      next.add(toolId);
    }
    onChangeGrants([...next]);
  };

  const selectAllTools = (serviceTools: Resource[]) => {
    const next = new Set(grantSet);
    for (const tool of serviceTools) {
      next.add(tool.id);
    }
    onChangeGrants([...next]);
  };

  const clearServiceGroup = (serviceId: string, serviceTools: Resource[]) => {
    const next = new Set(grantSet);
    next.delete(serviceId);
    for (const tool of serviceTools) {
      next.delete(tool.id);
    }
    onChangeGrants([...next]);
  };

  const toggleEmptyDir = (serviceId: string, allow: boolean) => {
    const next = new Set(grantSet);
    if (allow) next.add(serviceId);
    else next.delete(serviceId);
    onChangeGrants([...next]);
  };

  const toggleSkill = (skillId: string) => {
    const next = new Set(grantSet);
    if (next.has(skillId)) next.delete(skillId);
    else next.add(skillId);
    onChangeGrants([...next]);
  };

  if (tab === "skills") {
    if (restrictedSkills.length === 0 && publicSkills.length === 0) {
      return (
        <EmptyState
          icon={<Sparkles size={20} strokeWidth={1.75} />}
          title="没有符合条件的 Agent Skills"
          description={
            toolSearch || onlyGranted
              ? "尝试清空搜索词或关闭「仅看已授权」筛选。"
              : "在「Skills 来源」页面解析并发布技能后，可在此配置受限技能的角色可见性。"
          }
        />
      );
    }

    return (
      <div className="flex flex-col gap-4">
        {restrictedSkills.length > 0 && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-xs)] overflow-hidden">
            <div className="px-4 py-3 bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
                <Lock size={14} strokeWidth={1.75} className="text-[var(--text-secondary)]" />
                <span>受限技能（需显式授予角色）</span>
              </div>
              <Badge tone="info" mono>
                {restrictedSkills.filter((s) => grantSet.has(s.id)).length} / {restrictedSkills.length}
              </Badge>
            </div>
            <div className="grid grid-cols-2 max-[900px]:grid-cols-1 gap-3 p-3.5">
              {restrictedSkills.map((skill) => {
                const checked = grantSet.has(skill.id);
                return (
                  <label
                    key={skill.id}
                    className={cn(
                      "flex items-start gap-3 p-3 rounded-[var(--radius-sm)] border cursor-pointer transition-colors",
                      checked
                        ? "border-[var(--accent-border)] bg-[var(--accent-soft)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSkill(skill.id)}
                      className="mt-0.5 h-4 w-4 accent-[var(--primary)] cursor-pointer shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium text-[var(--text-primary)] break-words">{skill.name}</div>
                      {skill.description && (
                        <div className="text-[12px] text-[var(--text-tertiary)] mt-0.5 line-clamp-2">{skill.description}</div>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {publicSkills.length > 0 && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-xs)] overflow-hidden">
            <button
              type="button"
              onClick={() => setPublicSkillsOpen((prev) => !prev)}
              className="w-full px-4 py-3 bg-[var(--bg-subtle)] flex items-center justify-between gap-2 text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Sparkles size={14} strokeWidth={1.75} />
                <span>公开技能（{publicSkills.length} 项 · 默认对所有用户只读可见）</span>
              </span>
              {publicSkillsOpen ? (
                <ChevronDown size={15} strokeWidth={1.75} />
              ) : (
                <ChevronRight size={15} strokeWidth={1.75} />
              )}
            </button>
            {publicSkillsOpen && (
              <div className="grid grid-cols-2 max-[900px]:grid-cols-1 gap-3 p-3.5 border-t border-[var(--border-subtle)]">
                {publicSkills.map((skill) => (
                  <div
                    key={skill.id}
                    className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-divider)] bg-[var(--bg-subtle)] flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-[var(--text-primary)] break-words">{skill.name}</div>
                      {skill.description && (
                        <div className="text-[12px] text-[var(--text-tertiary)] mt-0.5 line-clamp-2">{skill.description}</div>
                      )}
                    </div>
                    <Badge tone="ok" className="shrink-0">公开只读</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {serviceGroups.length === 0 ? (
        <EmptyState
          title="没有符合筛选条件的服务或工具"
          description="尝试清空工具搜索词或关闭「仅看已授权」过滤。"
        />
      ) : (
        serviceGroups.map(({ service, allTools, visibleTools, grantedToolCount }) => {
          const expanded = expandedIds[service.id] ?? true;
          const directoryOnlyGranted = grantedToolCount === 0 && grantSet.has(service.id);

          return (
            <div
              key={service.id}
              className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-xs)] overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[var(--bg-subtle)]">
                <button
                  type="button"
                  onClick={() => onToggleExpand(service.id)}
                  className="flex flex-wrap items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
                >
                  {expanded ? (
                    <ChevronDown size={15} strokeWidth={1.75} className="text-[var(--text-secondary)] shrink-0" />
                  ) : (
                    <ChevronRight size={15} strokeWidth={1.75} className="text-[var(--text-secondary)] shrink-0" />
                  )}
                  <strong className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                    {service.name}
                  </strong>
                  <Badge tone={service.kind === "mcp" ? "info" : "neutral"}>
                    {connectionKindLabels[service.kind]}
                  </Badge>
                  <Badge tone={service.enabled ? "ok" : "neutral"}>
                    {service.enabled ? "已启用" : "未启用"}
                  </Badge>
                  {grantedToolCount > 0 && (
                    <Badge tone="ok">目录自动可见</Badge>
                  )}
                </button>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {grantedToolCount === 0 && (
                    <Tooltip content="未勾选子工具时，仅开放服务空目录，不开放调用权">
                      <label className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)] cursor-pointer select-none">
                        <Switch
                          checked={directoryOnlyGranted}
                          aria-label={`${service.name} 仅开放空目录`}
                          onCheckedChange={(checked) => toggleEmptyDir(service.id, checked)}
                        />
                        <span>仅空目录</span>
                      </label>
                    </Tooltip>
                  )}
                  <span className="font-mono text-[12px] text-[var(--text-secondary)] tabular-nums">
                    {grantedToolCount} / {allTools.length}
                  </span>
                  {allTools.length > 0 && (
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="secondary" onClick={() => selectAllTools(allTools)}>
                        全选工具
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => clearServiceGroup(service.id, allTools)}
                      >
                        清空
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {expanded && (
                <div className="border-t border-[var(--border-subtle)] p-3">
                  {visibleTools.length === 0 ? (
                    <p className="px-1.5 py-1 text-[12px] text-[var(--text-tertiary)]">
                      {allTools.length === 0 ? "该服务暂无已确认工具" : "当前筛选下无匹配工具"}
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 max-[960px]:grid-cols-1 gap-2">
                      {visibleTools.map((tool) => {
                        const checked = grantSet.has(tool.id);
                        return (
                          <label
                            key={tool.id}
                            className={cn(
                              "flex items-start gap-2.5 px-3 py-2.5 rounded-[var(--radius-sm)] border cursor-pointer transition-colors",
                              checked
                                ? "border-[var(--accent-border)] bg-[var(--accent-soft)]"
                                : "border-[var(--border-divider)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-subtle)]",
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleTool(service.id, allTools, tool.id)}
                              className="mt-0.5 h-4 w-4 accent-[var(--primary)] cursor-pointer shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="font-mono text-[13px] font-medium text-[var(--text-primary)] break-all">
                                {tool.name}
                              </div>
                              {tool.description && (
                                <div className="text-[12px] text-[var(--text-tertiary)] mt-0.5 line-clamp-2">
                                  {tool.description}
                                </div>
                              )}
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

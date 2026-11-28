import { ChevronDown, RefreshCw } from "lucide-react";
import { Badge, Button, Drawer, EmptyState, SearchInput, Skeleton } from "../ui";
import { formatDateTime } from "../../lib/api";
import { formatRepoLabel, skillSourceStatusMeta } from "../../lib/skills";
import type { ManagedSkill, SkillSource, SkillSourceDetails } from "../../types/skills";

export interface SkillSourceDrawerProps {
  open: boolean;
  source: SkillSource | null;
  detail: SkillSourceDetails | null;
  loading: boolean;
  busy: boolean;
  skillQuery: string;
  onSkillQueryChange: (value: string) => void;
  onClose: () => void;
  onRefresh: () => void;
  onUpdateSkill: (
    skill: ManagedSkill,
    change: { published?: boolean; visibility?: ManagedSkill["visibility"] },
  ) => void;
}

/** Right-side drawer for parsing a GitHub Skill source and managing its discovered Skills. */
export function SkillSourceDrawer({
  open,
  source,
  detail,
  loading,
  busy,
  skillQuery,
  onSkillQueryChange,
  onClose,
  onRefresh,
  onUpdateSkill,
}: SkillSourceDrawerProps) {
  const publishedCount = detail ? detail.skills.filter((s) => s.published).length : 0;
  const q = skillQuery.trim().toLowerCase();
  const visibleSkills = !detail
    ? []
    : !q
      ? detail.skills
      : detail.skills.filter((skill) =>
          `${skill.name} ${skill.description} ${skill.repoRelativeDir}`.toLowerCase().includes(q),
        );

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      size="lg"
      busy={busy}
      title={source ? formatRepoLabel(source.url) : "来源详情"}
      description={source?.url}
      headerExtra={
        source && (
          <>
            <Badge tone={skillSourceStatusMeta[source.status].tone}>
              {skillSourceStatusMeta[source.status].label}
            </Badge>
            <Button
              size="sm"
              variant={source.status === "pending" ? "primary" : "secondary"}
              loading={busy}
              disabled={loading || !detail}
              onClick={onRefresh}
            >
              <RefreshCw size={13} strokeWidth={1.75} />
              <span>{source.status === "pending" ? "解析来源" : "刷新来源"}</span>
            </Button>
          </>
        )
      }
    >
      {loading || !detail ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : (
        <div aria-label="来源详情" className="flex flex-col gap-4">
          <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--text-secondary)]">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                分支：<strong className="font-mono text-[var(--text-primary)]">{detail.source.ref || "默认分支"}</strong>
              </span>
              {detail.source.subpath && (
                <span>
                  目录：<strong className="font-mono text-[var(--text-primary)]">{detail.source.subpath}</strong>
                </span>
              )}
            </div>
            {detail.source.parsedAt && (
              <span className="font-mono text-[var(--text-tertiary)] break-all">
                完整快照 {detail.source.commitSha?.slice(0, 12)} · {formatDateTime(detail.source.parsedAt)}
              </span>
            )}
          </div>

          {detail.source.error && (
            <div
              role="alert"
              className="rounded-[var(--radius-sm)] border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] p-3 text-[13px] text-[var(--status-warn)] break-words"
            >
              <div>{detail.source.error}</div>
              {detail.source.parsedAt && <p className="mt-1 text-[12px]">当前条目保留上次完整快照。</p>}
            </div>
          )}

          {Boolean(detail.source.warnings?.length) && (
            <details className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-[12px] text-[var(--text-secondary)]">
              <summary className="cursor-pointer font-medium">
                解析提示（{detail.source.warnings.length}）
              </summary>
              <div className="mt-2 flex flex-col gap-1.5">
                {detail.source.warnings.map((warning, index) => (
                  <p key={index} className="break-words text-[var(--text-tertiary)]">
                    {warning}
                  </p>
                ))}
              </div>
            </details>
          )}

          {detail.skills.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)]">
                <span>发现的 Skills</span>
                <Badge tone="info" mono>
                  已发布 {publishedCount} / {detail.skills.length}
                </Badge>
              </div>
              {detail.skills.length > 4 && (
                <SearchInput
                  value={skillQuery}
                  onValueChange={onSkillQueryChange}
                  placeholder="过滤此来源内的 Skills…"
                  className="w-56 max-[640px]:w-full"
                />
              )}
            </div>
          )}

          {!detail.skills.length ? (
            <EmptyState
              title={detail.source.status === "ready" ? "未发现有效 Skills" : "尚无完整的 Skills 快照"}
              description={
                detail.source.status === "ready"
                  ? "此来源范围内未检测到包含有效 SKILL.md 的目录。"
                  : "点击右上角「解析来源」拉取仓库并扫描可用 Skills。"
              }
            />
          ) : (
            <div className="flex flex-col gap-3">
              {visibleSkills.map((skill) => (
                <article
                  key={skill.id}
                  aria-label={skill.name}
                  className="min-w-0 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-xs)]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[14px] font-semibold text-[var(--text-primary)] break-words">
                        {skill.name}
                      </h3>
                      <p className="mt-1 text-[12px] font-mono text-[var(--text-tertiary)] break-all">
                        {skill.repoRelativeDir}
                      </p>
                    </div>
                    <Badge
                      tone={skill.missing ? "warn" : skill.published ? "ok" : "neutral"}
                      className="shrink-0"
                    >
                      {skill.missing ? "来源已失效" : skill.published ? "已发布" : "未发布"}
                    </Badge>
                  </div>

                  {skill.description && (
                    <p className="mt-2.5 text-[13px] text-[var(--text-secondary)] leading-relaxed break-words">
                      {skill.description}
                    </p>
                  )}

                  <div className="mt-4 pt-3 border-t border-[var(--border-divider)] flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
                      <span>可见性</span>
                      <span className="relative inline-flex items-center">
                        <select
                          aria-label={`${skill.name}可见性`}
                          disabled={busy}
                          value={skill.visibility}
                          onChange={(event) =>
                            onUpdateSkill(skill, {
                              visibility: event.target.value as ManagedSkill["visibility"],
                            })
                          }
                          className="appearance-none h-8 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-2.5 pr-7 text-[12px] text-[var(--text-primary)] shadow-[var(--shadow-xs)] hover:border-[var(--border-strong)] focus:outline-none focus:border-[var(--border-focus)] disabled:opacity-50 cursor-pointer"
                        >
                          <option value="public">公开</option>
                          <option value="restricted">特殊（按角色可见）</option>
                        </select>
                        <ChevronDown
                          size={13}
                          strokeWidth={1.75}
                          className="pointer-events-none absolute right-2 text-[var(--text-tertiary)]"
                        />
                      </span>
                    </label>

                    <Button
                      size="sm"
                      variant={skill.published ? "secondary" : "primary"}
                      disabled={busy || (skill.missing && !skill.published)}
                      onClick={() => onUpdateSkill(skill, { published: !skill.published })}
                    >
                      {skill.published ? "取消发布" : "发布"}
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}

          <p className="text-[12px] text-[var(--text-tertiary)]">
            特殊条目在“角色与授权”中分配；公开 GitHub 来源的权限仅控制广场可见性。
          </p>
        </div>
      )}
    </Drawer>
  );
}

import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { PageHeader } from "../components/layout/PageHeader";
import { Button, Field, Input, Modal } from "../components/ui";
import { api, errorMessage, formatDateTime, isAbortError } from "../lib/api";
import type { ManagedSkill, SkillSource, SkillSourceDetails } from "../types/skills";

const statusLabels = { pending: "待解析", ready: "解析完成", error: "解析失败", incomplete: "解析不完整" };

export function SkillSourcesPage() {
  const [sources, setSources] = useState<SkillSource[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<SkillSourceDetails | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [ref, setRef] = useState("");
  const [subpath, setSubpath] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const refreshController = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void api<{ sources: SkillSource[] }>("/api/admin/skill-sources", { signal: controller.signal })
      .then((result) => setSources(result.sources)).catch((reason) => { if (!isAbortError(reason)) setError(errorMessage(reason)); });
    return () => { controller.abort(); refreshController.current?.abort(); };
  }, []);
  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController(); setDetail(null);
    void api<SkillSourceDetails>(`/api/admin/skill-sources/${selected}`, { signal: controller.signal })
      .then(setDetail).catch((reason) => { if (!isAbortError(reason)) setError(errorMessage(reason)); });
    return () => controller.abort();
  }, [selected]);

  const register = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const result = await api<{ source: SkillSource }>("/api/admin/skill-sources", { method: "POST", body: JSON.stringify({ url: url.trim(), ...(ref ? { ref: ref.trim() } : {}), ...(subpath ? { subpath: subpath.trim() } : {}) }) });
      setSources((previous) => [...previous, result.source]); setSelected(result.source.id); setModalOpen(false); setUrl(""); setRef(""); setSubpath("");
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  };
  const refresh = async () => {
    if (!detail) return;
    const controller = new AbortController(); refreshController.current = controller; setBusy(true); setError("");
    try {
      const result = await api<SkillSourceDetails>(`/api/admin/skill-sources/${detail.source.id}/refresh`, { method: "POST", signal: controller.signal });
      setDetail(result); setSources((previous) => previous.map((source) => source.id === result.source.id ? result.source : source));
      if (result.source.status === "ready") toast.success("来源解析完成，请选择要发布的 Skills");
    } catch (reason) { if (!isAbortError(reason)) setError(errorMessage(reason)); }
    finally { setBusy(false); refreshController.current = null; }
  };
  const updateSkill = async (skill: ManagedSkill, change: { published?: boolean; visibility?: ManagedSkill["visibility"] }) => {
    setBusy(true); setError("");
    try {
      const result = await api<{ skill: ManagedSkill }>(`/api/admin/skills/${skill.id}`, { method: "PATCH", body: JSON.stringify(change) });
      setDetail((previous) => previous ? { ...previous, skills: previous.skills.map((entry) => entry.id === skill.id ? result.skill : entry) } : previous);
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  };

  return <>
    <PageHeader title="Skills 来源" description="登记 GitHub 来源，解析后选择发布；刷新保留已有发布选择与角色授权。" actions={<Button variant="primary" onClick={() => { setError(""); setModalOpen(true); }}>登记来源</Button>} />
    {error && <p role="alert" className="mb-4 text-[13px] text-[#B91C1C]">{error}</p>}
    <div className="grid grid-cols-[minmax(0,300px)_minmax(0,1fr)] max-[1024px]:grid-cols-1 gap-5">
      <section aria-label="来源列表" className="min-w-0 flex flex-col gap-2">
        {!sources.length && <p className="text-[13px] text-[#5B6270]">尚未登记来源。</p>}
        {sources.map((source) => <button key={source.id} disabled={busy} onClick={() => setSelected(source.id)} className={`text-left min-w-0 rounded-lg border bg-white p-4 ${selected === source.id ? "border-[#2563EB]" : "border-[#E2E5EC]"}`}>
          <span className="block break-all text-[13px]">{source.url}</span><span className="block mt-2 text-[12px] text-[#5B6270]">{statusLabels[source.status]}</span>
        </button>)}
      </section>
      <section aria-label="来源详情" className="min-w-0">
        {!detail ? <p className="text-[13px] text-[#5B6270]">{selected ? "正在读取来源…" : "选择来源以解析和管理 Skills。"}</p> : <>
          <div className="flex items-center justify-between gap-3 mb-4"><h2 className="text-[16px] font-semibold">来源详情</h2><Button loading={busy} onClick={() => void refresh()}>{detail.source.status === "pending" ? "解析来源" : "刷新来源"}</Button></div>
          {detail.source.parsedAt && <p className="mb-3 text-[12px] text-[#5B6270] break-all">完整快照 {detail.source.commitSha?.slice(0, 12)} · {formatDateTime(detail.source.parsedAt)}</p>}
          {detail.source.error && <div role="alert" className="mb-4 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[13px] break-words">{detail.source.error}{detail.source.parsedAt && <p className="mt-1">当前条目保留上次完整快照。</p>}</div>}
          {Boolean(detail.source.warnings?.length) && <details className="mb-4 text-[12px] text-[#5B6270]"><summary>解析提示（{detail.source.warnings.length}）</summary>{detail.source.warnings.map((warning, index) => <p key={index} className="mt-2 break-words">{warning}</p>)}</details>}
          {!detail.skills.length && <p className="text-[13px] text-[#5B6270]">{detail.source.status === "ready" ? "此来源范围未发现有效 Skills。" : "尚无完整的 Skills 快照。"}</p>}
          <div className="flex flex-col gap-3">{detail.skills.map((skill) => <article key={skill.id} aria-label={skill.name} className="min-w-0 rounded-lg border border-[#E2E5EC] bg-white p-4">
            <div className="flex items-start justify-between gap-3"><h3 className="text-[14px] font-semibold break-words">{skill.name}</h3><span className="text-[12px] shrink-0 text-[#5B6270]">{skill.missing ? "来源已失效" : skill.published ? "已发布" : "未发布"}</span></div>
            <p className="mt-2 text-[13px] text-[#4B5563] break-words">{skill.description}</p><p className="mt-2 text-[12px] font-mono text-[#5B6270] break-all">{skill.repoRelativeDir}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3"><label className="text-[12px] flex items-center gap-2">可见性<select aria-label={`${skill.name}可见性`} disabled={busy} value={skill.visibility} onChange={(event) => void updateSkill(skill, { visibility: event.target.value as ManagedSkill["visibility"] })} className="h-9 rounded border border-[#CBD2DF] bg-white px-2"><option value="public">公开</option><option value="restricted">特殊（按角色可见）</option></select></label>
              <Button disabled={busy || (skill.missing && !skill.published)} onClick={() => void updateSkill(skill, { published: !skill.published })}>{skill.published ? "取消发布" : "发布"}</Button>
            </div>
          </article>)}</div>
          <p className="mt-4 text-[12px] text-[#5B6270]">特殊条目在“角色与授权”中分配；公开 GitHub 来源的权限仅控制广场可见性。</p>
        </>}
      </section>
    </div>
    <Modal open={modalOpen} onOpenChange={setModalOpen} title="登记 GitHub 来源" busy={busy} footer={<Button variant="primary" type="submit" form="skill-source-form" loading={busy}>登记</Button>}>
      <form id="skill-source-form" onSubmit={(event) => void register(event)} className="flex flex-col gap-4">
        <Field label="GitHub 地址" htmlFor="skill-source-url" required hint="公开仓库或 tree 目录地址。"><Input id="skill-source-url" value={url} onChange={(event) => setUrl(event.target.value)} required placeholder="https://github.com/owner/repo" /></Field>
        <Field label="明确 ref（可选）" htmlFor="skill-source-ref" hint="分支名存在歧义时填写，例如 feature/foo。"><Input id="skill-source-ref" value={ref} onChange={(event) => setRef(event.target.value)} /></Field>
        <Field label="明确子目录（可选）" htmlFor="skill-source-path"><Input id="skill-source-path" value={subpath} onChange={(event) => setSubpath(event.target.value)} placeholder="skills" /></Field>
        {error && <p role="alert" className="text-[13px] text-[#B91C1C]">{error}</p>}
      </form>
    </Modal>
  </>;
}

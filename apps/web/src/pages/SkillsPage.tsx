import { useEffect, useState } from "react";
import { Boxes } from "lucide-react";
import { toast } from "sonner";
import { Button, SearchInput } from "../components/ui";
import { api, errorMessage, formatDateTime, isAbortError } from "../lib/api";
import { copyText } from "../lib/clipboard";
import type { SessionUser } from "../types";
import type { PlazaSkill } from "../types/skills";

export function SkillsPage({ user, onWorkspace }: { user: SessionUser | null; onWorkspace: () => void }) {
  const [skills, setSkills] = useState<PlazaSkill[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [copying, setCopying] = useState<string | null>(null);
  const [command, setCommand] = useState<{ id: string; text: string } | null>(null);
  const [agents, setAgents] = useState<string[]>([]);
  const [agent, setAgent] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void api<{ skills: PlazaSkill[]; agents: string[] }>("/api/skills", { signal: controller.signal })
      .then((result) => { setSkills(result.skills); setAgents(result.agents); })
      .catch((reason) => { if (!isAbortError(reason)) setError(errorMessage(reason)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [user?.id]);
  const needle = query.toLowerCase().trim();
  const visible = skills.filter((skill) => `${skill.name} ${skill.description} ${skill.sourceUrl}`.toLowerCase().includes(needle));
  const copyCommand = async (skill: PlazaSkill) => {
    setCopying(skill.id); setError("");
    try {
      const result = await api<{ command: string }>(`/api/skills/${skill.id}/command${agent ? `?agent=${encodeURIComponent(agent)}` : ""}`);
      setCommand({ id: skill.id, text: result.command });
      if (await copyText(result.command)) toast.success("安装命令已复制，请在本机终端执行");
      else setError("无法自动复制，请手动复制下面的安装命令");
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setCopying(null); }
  };
  return <main className="min-h-screen bg-[#F5F6F8] text-[#111827]">
    <header className="border-b border-[#E2E5EC] bg-white px-6 py-4 flex items-center justify-between gap-4">
      <span className="flex items-center gap-2 font-semibold"><Boxes size={20} />Agent Hub</span>
      <Button onClick={onWorkspace}>{user ? "进入工作台" : "登录工作台"}</Button>
    </header>
    <div className="max-w-[1160px] mx-auto px-6 py-10 max-[768px]:px-4">
      <h1 className="text-[28px] font-semibold tracking-tight">Skills 广场</h1>
      <p className="mt-2 text-[14px] text-[#4B5563]">发现管理员精选的工作流能力，从来源仓库安装到你的 Agent。</p>
      <div className="my-6 flex flex-wrap items-end gap-4"><div className="max-w-[520px] flex-1 min-w-[220px]"><SearchInput aria-label="搜索 Skills" value={query} onValueChange={setQuery} placeholder="搜索名称、描述或来源…" /></div>
        <label className="flex flex-col gap-1.5 text-[12px] text-[#4B5563]">安装目标 Agent<select aria-label="安装目标 Agent" value={agent} disabled={Boolean(copying)} onChange={(event) => { setAgent(event.target.value); setCommand(null); }} className="h-9 rounded border border-[#CBD2DF] bg-white px-3 text-[13px]"><option value="">本地 CLI 自动选择</option>{agents.map((id) => <option key={id} value={id}>{id}</option>)}</select></label>
      </div>
      {error && <p role="alert" className="text-[#B91C1C]">{error}</p>}
      {loading ? <p>正在读取 Skills…</p> : !visible.length ? <p className="text-[13px] text-[#5B6270]">{query ? "没有匹配的 Skills" : "暂无已发布的 Skills"}</p> :
        <div className="grid grid-cols-2 max-[768px]:grid-cols-1 gap-4">{visible.map((skill) => <article key={skill.id} aria-label={skill.name} className="min-w-0 rounded-lg border border-[#E2E5EC] bg-white p-5">
          <h2 className="font-semibold break-words">{skill.name}</h2><p className="mt-2 text-[13px] text-[#4B5563] break-words">{skill.description}</p>
          {skill.visibility === "restricted" && <span className="mt-2 inline-block rounded bg-[#EFF6FF] px-2 py-1 text-[11px] text-[#1D4ED8]">特殊条目</span>}
          <a href={skill.sourceUrl} target="_blank" rel="noreferrer" className="mt-3 block text-[12px] text-[#2563EB] break-all">{skill.sourceUrl}</a>
          <p className="mt-2 text-[12px] font-mono text-[#5B6270] break-all">{skill.repoRelativeDir} · {skill.ref ?? "默认分支"}</p>
          <p className="mt-2 text-[12px] text-[#5B6270]">快照 {skill.commitSha.slice(0, 12)} · {formatDateTime(skill.parsedAt)}</p>
          {skill.refreshStatus !== "ready" && <p className="mt-2 text-[12px] text-[#B45309]">最近刷新未完成，当前展示上次完整快照。</p>}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-[12px] text-[#5B6270]">{skill.ref && /^[a-f0-9]{40}$/i.test(skill.ref) ? "安装固定于指定提交" : "安装跟随来源分支"}</p><Button disabled={Boolean(copying)} loading={copying === skill.id} onClick={() => void copyCommand(skill)}>复制安装命令</Button></div>
          {command?.id === skill.id && <pre className="mt-3 max-w-full overflow-x-auto rounded bg-[#F5F6F8] p-3 text-[12px] font-mono">{command.text}</pre>}
        </article>)}</div>}
    </div>
  </main>;
}

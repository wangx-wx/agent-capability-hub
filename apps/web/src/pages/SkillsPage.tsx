import { useEffect, useState } from "react";
import { Boxes } from "lucide-react";
import { Button, SearchInput } from "../components/ui";
import { api, errorMessage, isAbortError } from "../lib/api";
import type { SessionUser } from "../types";
import type { PlazaSkill } from "../types/skills";

export function SkillsPage({ user, onWorkspace }: { user: SessionUser | null; onWorkspace: () => void }) {
  const [skills, setSkills] = useState<PlazaSkill[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    void api<{ skills: PlazaSkill[] }>("/api/skills", { signal: controller.signal })
      .then((result) => setSkills(result.skills))
      .catch((reason) => { if (!isAbortError(reason)) setError(errorMessage(reason)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [user?.id]);
  const needle = query.toLowerCase().trim();
  const visible = skills.filter((skill) => `${skill.name} ${skill.description} ${skill.sourceUrl}`.toLowerCase().includes(needle));
  return <main className="min-h-screen bg-[#F5F6F8] text-[#111827]">
    <header className="border-b border-[#E2E5EC] bg-white px-6 py-4 flex items-center justify-between gap-4">
      <span className="flex items-center gap-2 font-semibold"><Boxes size={20} />Agent Hub</span>
      <Button onClick={onWorkspace}>{user ? "进入工作台" : "登录工作台"}</Button>
    </header>
    <div className="max-w-[1160px] mx-auto px-6 py-10 max-[768px]:px-4">
      <h1 className="text-[28px] font-semibold tracking-tight">Skills 广场</h1>
      <p className="mt-2 text-[14px] text-[#4B5563]">发现管理员精选的工作流能力，从来源仓库安装到你的 Agent。</p>
      <div className="my-6 max-w-[520px]"><SearchInput aria-label="搜索 Skills" value={query} onValueChange={setQuery} placeholder="搜索名称、描述或来源…" /></div>
      {error && <p role="alert" className="text-[#B91C1C]">{error}</p>}
      {loading ? <p>正在读取 Skills…</p> : !visible.length ? <p className="text-[13px] text-[#5B6270]">{query ? "没有匹配的 Skills" : "暂无已发布的 Skills"}</p> :
        <div className="grid grid-cols-2 max-[768px]:grid-cols-1 gap-4">{visible.map((skill) => <article key={skill.id} aria-label={skill.name} className="min-w-0 rounded-lg border border-[#E2E5EC] bg-white p-5">
          <h2 className="font-semibold break-words">{skill.name}</h2><p className="mt-2 text-[13px] text-[#4B5563] break-words">{skill.description}</p>
          <a href={skill.sourceUrl} target="_blank" rel="noreferrer" className="mt-3 block text-[12px] text-[#2563EB] break-all">{skill.sourceUrl}</a>
        </article>)}</div>}
    </div>
  </main>;
}

import { parse } from "yaml";

// Metadata cleaning follows vercel-labs/skills v1.9.0 src/sanitize.ts (MIT).
export function cleanSkillMetadata(value: string): string {
  return value.replace(/\x1b\][\s\S]*?(?:\x07|\x1b\\)/g, "")
    .replace(/\x1b[P^_][\s\S]*?(?:\x1b\\)/g, "")
    .replace(/\x1b\[[\x30-\x3f]*[\x20-\x2f]*[\x40-\x7e]/g, "")
    .replace(/\x1b[\x20-\x7e]/g, "").replace(/[\x80-\x9f]/g, "")
    .replace(/[\x00-\x08\x0b\x0c\x0d-\x1a\x1c-\x1f\x7f]/g, "")
    .replace(/[\r\n]+/g, " ").trim();
}

export function parseSkillMetadata(text: string) {
  const frontmatter = text.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
  const data = frontmatter ? parse(frontmatter) : null;
  if (typeof data?.name !== "string" || typeof data?.description !== "string") throw new Error("name 和 description 必须是非空字符串");
  const name = cleanSkillMetadata(data.name);
  const description = cleanSkillMetadata(data.description);
  if (!name || !description) throw new Error("name 和 description 清理后不能为空");
  const internal = data.metadata?.internal;
  if (internal === true || internal === "true" || internal === "1") return null;
  return { name, description };
}

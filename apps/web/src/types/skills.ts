export interface PlazaSkill {
  id: string;
  name: string;
  description: string;
  sourceUrl: string;
  repoRelativeDir: string;
  visibility: "public" | "restricted";
  ref: string | null;
  commitSha: string;
  parsedAt: string;
  refreshStatus: string;
}

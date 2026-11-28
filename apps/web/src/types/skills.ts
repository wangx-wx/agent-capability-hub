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

export interface SkillSource {
  id: string;
  url: string;
  status: "pending" | "ready" | "error" | "incomplete";
  ref: string | null;
  subpath: string | null;
  commitSha: string | null;
  parsedAt: string | null;
  lastAttemptAt: string | null;
  warnings: string[];
  error: string | null;
  errorCode: string | null;
}

export interface ManagedSkill {
  id: string;
  name: string;
  description: string;
  repoRelativeDir: string;
  visibility: "public" | "restricted";
  published: boolean;
  missing: boolean;
  missingReason: string | null;
}

export interface SkillSourceDetails { source: SkillSource; skills: ManagedSkill[] }

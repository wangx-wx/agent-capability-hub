# `skills@1.9.0` CLI 对照验证报告

- Date: 2026-11-28
- CLI Baseline: `skills@1.9.0`
- Host FS case-sensitive: `false`（macOS APFS 默认大小写不敏感；字面量 `SKILL.md` 依据 `src/skills.ts:47-55` 大小写敏感文件系统语义）
- Result: **16/16 PASSED**

| Group | Case | Result | Detail |
|---|---|---|---|
| Setup | skills@1.9.0 version | PASS | `stdout=1.9.0` |
| G1-Env | default excludes internal (bool true & string "1") | PASS | `status=0` |
| G1-Env | INSTALL_INTERNAL_SKILLS=1 enables internal skills | PASS | `status=0` |
| G2-Search | root SKILL.md returns early without scanning skills/ | PASS | `status=0` |
| G2-Search | root depth-1 & container depth-3 boundary | PASS | `status=0` |
| G2-Search | invalid/internal SKILL.md in container shadows nested child | PASS | `status=0` |
| G2-Search | 5-level fallback does not shadow children and stops at depth 5 | PASS | `status=0` |
| G3-LockManifest | skills-lock.json filters installed agent skill; skills.sh.json (./ required) & plugin.json discovered | PASS | `status=0, noLocked=true, hasOwn=true, hasCustomSh=true, ignoredNoDotSlash=true, hasPlugin=true` |
| G4-TargetBind | repo-level default list hides internal "review" and shows public "review" + "Review" | PASS | `status=0` |
| G4-TargetBind | repo-level add --skill=review can mis-install internal or case-variant instead of exact public skill | PASS | `status=0, hitInternalA=false, hitPublicB=false, hitUpperC=true` |
| G4-TargetBind | bound directory add <repo>/skills/b-public --skill=review installs exact public skill | PASS | `status=0, installedPublicB=true` |
| G5-SourceHost | GH_HOST=github.com + shorthand#feature%2Ffoo parses github.com + ref=feature/foo + subpath | PASS | `url=true, ref=true, subpath=true` |
| G5-SourceHost | without GH_HOST=github.com override, GH_HOST redirects shorthand to enterprise host | PASS | `hijackedToGhe=true` |
| G5-SourceHost | dir containing "#" is truncated by parseFragmentRef (confirms rejection rule) | PASS | `hashDirBroken=true` |
| G6-Escape | space-separated "--skill -foo" is rejected by CLI arg parser | PASS | `status=1` |
| G6-Escape | POSIX sh -c with single-quote escaping + --skill= passes all tricky names without injection | PASS | `all 7 cases passed` |

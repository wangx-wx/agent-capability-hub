#!/usr/bin/env node
/**
 * 对照验证脚本：实测 npm skills@1.9.0 的真实发现、安装定位、来源解析与 POSIX shell 参数转义行为。
 * 所有临时测试目录在退出前自动清理。
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const reportLines = [];
const results = [];

function record(group, name, passed, detail) {
  results.push({ group, name, passed, detail });
  const icon = passed ? 'PASS' : 'FAIL';
  console.log(`[${icon}] (${group}) ${name}: ${detail}`);
}

function writeFiles(root, files) {
  for (const [rel, content] of Object.entries(files)) {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content, 'utf8');
  }
}

function skillMd(name, desc, extraFrontmatter = '') {
  return `---\nname: ${JSON.stringify(name)}\ndescription: ${JSON.stringify(desc)}\n${extraFrontmatter}---\n\n# ${name}\n`;
}

function quotePosix(str) {
  return `'${str.replace(/'/g, `'\\''`)}'`;
}

// 1. 解析本地 npx 缓存或下载 skills@1.9.0 的入口脚本，避免每次重复拉取
function resolveSkillsBin(workRoot) {
  const npmRoot = join(workRoot, 'skills-1.9.0-pkg');
  mkdirSync(npmRoot, { recursive: true });
  execFileSync('npm', ['init', '-y'], { cwd: npmRoot, stdio: 'pipe' });
  execFileSync('npm', ['install', '--no-audit', '--no-fund', 'skills@1.9.0'], {
    cwd: npmRoot,
    stdio: 'pipe',
  });
  return join(npmRoot, 'node_modules', '.bin', 'skills');
}

function runSkills(bin, args, envExtra = {}, cwd = undefined) {
  const env = { ...process.env, NO_COLOR: '1', CI: '1', ...envExtra };
  delete env.INSTALL_INTERNAL_SKILLS;
  if ('INSTALL_INTERNAL_SKILLS' in envExtra) {
    if (envExtra.INSTALL_INTERNAL_SKILLS === undefined) {
      delete env.INSTALL_INTERNAL_SKILLS;
    } else {
      env.INSTALL_INTERNAL_SKILLS = envExtra.INSTALL_INTERNAL_SKILLS;
    }
  }
  const res = spawnSync(bin, args, { encoding: 'utf8', env, cwd, timeout: 30000 });
  return {
    status: res.status,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
    combined: `${res.stdout || ''}\n${res.stderr || ''}`,
  };
}

const workRoot = mkdtempSync(join(tmpdir(), 'skills-190-verify-'));
try {
  console.log('Installing skills@1.9.0 into temporary directory for verification...');
  const skillsBin = resolveSkillsBin(workRoot);
  const ver = runSkills(skillsBin, ['--version']);
  record('Setup', 'skills@1.9.0 version', ver.stdout.trim() === '1.9.0', `stdout=${ver.stdout.trim()}`);

  // 检测当前文件系统是否大小写敏感
  const caseDir = join(workRoot, 'case-check');
  mkdirSync(caseDir, { recursive: true });
  writeFileSync(join(caseDir, 'a'), '1');
  const isCaseSensitiveFs = !existsSync(join(caseDir, 'A'));
  console.log(`Current host filesystem case-sensitive: ${isCaseSensitiveFs}`);

  // ─── 组 1: 环境与文件名 ───
  {
    const repo = join(workRoot, 'g1-internal');
    writeFiles(repo, {
      'skills/pub/SKILL.md': skillMd('pub-skill', 'Public skill'),
      'skills/priv/SKILL.md': skillMd('priv-skill', 'Internal skill', 'metadata:\n  internal: true\n'),
      'skills/priv-str/SKILL.md': skillMd('priv-str-skill', 'Internal string', 'metadata:\n  internal: "1"\n'),
    });
    const rDefault = runSkills(skillsBin, ['add', repo, '--list']);
    record(
      'G1-Env',
      'default excludes internal (bool true & string "1")',
      rDefault.status === 0 &&
        rDefault.combined.includes('pub-skill') &&
        !rDefault.combined.includes('priv-skill') &&
        !rDefault.combined.includes('priv-str-skill'),
      `status=${rDefault.status}`
    );

    const rEnv = runSkills(skillsBin, ['add', repo, '--list'], { INSTALL_INTERNAL_SKILLS: '1' });
    record(
      'G1-Env',
      'INSTALL_INTERNAL_SKILLS=1 enables internal skills',
      rEnv.status === 0 &&
        rEnv.combined.includes('pub-skill') &&
        rEnv.combined.includes('priv-skill') &&
        rEnv.combined.includes('priv-str-skill'),
      `status=${rEnv.status}`
    );
  }

  // ─── 组 2: 搜索规则（root 提前返回、depth-1/depth-3、遮蔽、5层兜底不遮蔽） ───
  {
    // 2a: root SKILL.md 提前返回
    const repo = join(workRoot, 'g2-root-early');
    writeFiles(repo, {
      'SKILL.md': skillMd('root-skill', 'Root skill'),
      'skills/sub/SKILL.md': skillMd('sub-skill', 'Sub skill'),
    });
    const r = runSkills(skillsBin, ['add', repo, '--list']);
    record(
      'G2-Search',
      'root SKILL.md returns early without scanning skills/',
      r.status === 0 && r.combined.includes('root-skill') && !r.combined.includes('sub-skill'),
      `status=${r.status}`
    );
  }

  {
    // 2b: searchRoot depth-1 vs skills/ depth-3 (不发现 depth-4)
    const repo = join(workRoot, 'g2-depths');
    writeFiles(repo, {
      'top-one/SKILL.md': skillMd('root-d1', 'Root depth 1'),
      'top-two/nested/SKILL.md': skillMd('root-d2-should-skip', 'Root depth 2'),
      'skills/c1/c2/d3/SKILL.md': skillMd('container-d3', 'Container depth 3'),
      'skills/c1/c2/c3/d4/SKILL.md': skillMd('container-d4-should-skip', 'Container depth 4'),
    });
    const r = runSkills(skillsBin, ['add', repo, '--list']);
    record(
      'G2-Search',
      'root depth-1 & container depth-3 boundary',
      r.status === 0 &&
        r.combined.includes('root-d1') &&
        !r.combined.includes('root-d2-should-skip') &&
        r.combined.includes('container-d3') &&
        !r.combined.includes('container-d4-should-skip'),
      `status=${r.status}`
    );
  }

  {
    // 2c: 容器内无效/internal 父目录遮蔽子目录
    const repo = join(workRoot, 'g2-shadow');
    writeFiles(repo, {
      'skills/good/SKILL.md': skillMd('good-skill', 'Valid skill'),
      'skills/bad-parent/SKILL.md': '---\nname: 123\n---\ninvalid',
      'skills/bad-parent/child/SKILL.md': skillMd('child-under-invalid', 'Should be shadowed'),
      'skills/int-parent/SKILL.md': skillMd('int-parent', 'Internal', 'metadata:\n  internal: true\n'),
      'skills/int-parent/child/SKILL.md': skillMd('child-under-internal', 'Should be shadowed'),
    });
    const r = runSkills(skillsBin, ['add', repo, '--list']);
    record(
      'G2-Search',
      'invalid/internal SKILL.md in container shadows nested child',
      r.status === 0 &&
        r.combined.includes('good-skill') &&
        !r.combined.includes('child-under-invalid') &&
        !r.combined.includes('child-under-internal'),
      `status=${r.status}`
    );
  }

  {
    // 2d: 五层兜底不遮蔽，且超过 5 层不发现
    const repo = join(workRoot, 'g2-fallback');
    writeFiles(repo, {
      'a/b/SKILL.md': skillMd('fb-d2', 'Fallback depth 2'),
      'a/b/c/d/e/SKILL.md': skillMd('fb-d5-nested-under-d2', 'Fallback depth 5 under d2'),
      'a/b/c/d/e/f/SKILL.md': skillMd('fb-d6-should-skip', 'Fallback depth 6'),
    });
    const r = runSkills(skillsBin, ['add', repo, '--list']);
    record(
      'G2-Search',
      '5-level fallback does not shadow children and stops at depth 5',
      r.status === 0 &&
        r.combined.includes('fb-d2') &&
        r.combined.includes('fb-d5-nested-under-d2') &&
        !r.combined.includes('fb-d6-should-skip'),
      `status=${r.status}`
    );
  }

  // ─── 组 3: 清单与 skills-lock.json ───
  {
    const repo = join(workRoot, 'g3-lock-manifest');
    writeFiles(repo, {
      'skills-lock.json': JSON.stringify({
        version: 1,
        skills: {
          'locked-third-party': { source: 'other/repo', sourceType: 'github', computedHash: 'abc' },
        },
      }),
      '.agents/skills/locked-third-party/SKILL.md': skillMd('locked-third-party', 'Installed third-party'),
      '.agents/skills/own-agent-skill/SKILL.md': skillMd('own-agent-skill', 'Repo own agent skill'),
      'skills.sh.json': JSON.stringify({ paths: ['./custom-containers', 'no-dot-slash'] }),
      'custom-containers/cat/sub/SKILL.md': skillMd('custom-sh-skill', 'From skills.sh.json'),
      'no-dot-slash/ignored/SKILL.md': skillMd('no-dot-slash-ignored', 'Missing ./ prefix should be ignored'),
      '.claude-plugin/plugin.json': JSON.stringify({
        name: 'demo-plugin',
        skills: ['./plug-dir/my-plug-skill'],
      }),
      'plug-dir/my-plug-skill/SKILL.md': skillMd('plugin-skill', 'From plugin.json'),
    });
    const r = runSkills(skillsBin, ['add', repo, '--list']);
    const noLocked = !r.combined.includes('locked-third-party');
    const hasOwn = r.combined.includes('own-agent-skill');
    const hasCustomSh = r.combined.includes('custom-sh-skill');
    const ignoredNoDotSlash = !r.combined.includes('no-dot-slash-ignored');
    const hasPlugin = r.combined.includes('plugin-skill');
    record(
      'G3-LockManifest',
      'skills-lock.json filters installed agent skill; skills.sh.json (./ required) & plugin.json discovered',
      r.status === 0 && noLocked && hasOwn && hasCustomSh && ignoredNoDotSlash && hasPlugin,
      `status=${r.status}, noLocked=${noLocked}, hasOwn=${hasOwn}, hasCustomSh=${hasCustomSh}, ignoredNoDotSlash=${ignoredNoDotSlash}, hasPlugin=${hasPlugin}`
    );
    if (!(r.status === 0 && noLocked && hasOwn && hasCustomSh && hasPlugin)) {
      console.log('--- G3 output ---\n' + r.combined + '\n--- end G3 ---');
    }
  }

  // ─── 组 4: 安装定位反例（T2：internal 同名 & 大小写变体） ───
  {
    const repo = join(workRoot, 'g4-collision');
    writeFiles(repo, {
      'skills/a-internal/SKILL.md': skillMd('review', 'INTERNAL-MARKER-A', 'metadata:\n  internal: true\n'),
      'skills/b-public/SKILL.md': skillMd('review', 'PUBLIC-MARKER-B'),
      'skills/c-upper/SKILL.md': skillMd('Review', 'UPPER-MARKER-C'),
    });

    // 4a: 仓库级 --list 默认只展示公开条目 b-public 和 c-upper
    const rList = runSkills(skillsBin, ['add', repo, '--list']);
    record(
      'G4-TargetBind',
      'repo-level default list hides internal "review" and shows public "review" + "Review"',
      rList.status === 0 &&
        !rList.combined.includes('INTERNAL-MARKER-A') &&
        rList.combined.includes('PUBLIC-MARKER-B') &&
        rList.combined.includes('UPPER-MARKER-C'),
      `status=${rList.status}`
    );

    // 4b: 仓库级安装 --skill='review' 到隔离项目目录，观察是否命中了 internal 或把 Review 也装进去了
    const installRepoLevel = join(workRoot, 'g4-install-repo');
    mkdirSync(installRepoLevel, { recursive: true });
    const rInstallRepo = runSkills(
      skillsBin,
      ['add', repo, '--skill=review', '-a', 'codex', '-y'],
      {},
      installRepoLevel
    );
    const repoInstalledMd = existsSync(join(installRepoLevel, '.agents/skills/review/SKILL.md'))
      ? readFileSync(join(installRepoLevel, '.agents/skills/review/SKILL.md'), 'utf8')
      : '';
    const repoHitInternal = repoInstalledMd.includes('INTERNAL-MARKER-A');
    const repoHitUpper = repoInstalledMd.includes('UPPER-MARKER-C');
    const repoHitPublic = repoInstalledMd.includes('PUBLIC-MARKER-B');
    record(
      'G4-TargetBind',
      'repo-level add --skill=review can mis-install internal or case-variant instead of exact public skill',
      rInstallRepo.status === 0 && (repoHitInternal || repoHitUpper || !repoHitPublic),
      `status=${rInstallRepo.status}, hitInternalA=${repoHitInternal}, hitPublicB=${repoHitPublic}, hitUpperC=${repoHitUpper}`
    );

    // 4c: 绑定所选目录 skills/b-public 安装，确认精准装入 PUBLIC-MARKER-B 且不装 UPPER-MARKER-C
    const installBound = join(workRoot, 'g4-install-bound');
    mkdirSync(installBound, { recursive: true });
    const rInstallBound = runSkills(
      skillsBin,
      ['add', join(repo, 'skills/b-public'), '--skill=review', '-a', 'codex', '-y'],
      {},
      installBound
    );
    const boundInstalledMd = existsSync(join(installBound, '.agents/skills/review/SKILL.md'))
      ? readFileSync(join(installBound, '.agents/skills/review/SKILL.md'), 'utf8')
      : '';
    record(
      'G4-TargetBind',
      'bound directory add <repo>/skills/b-public --skill=review installs exact public skill',
      rInstallBound.status === 0 &&
        boundInstalledMd.includes('PUBLIC-MARKER-B') &&
        !boundInstalledMd.includes('INTERNAL-MARKER-A') &&
        !boundInstalledMd.includes('UPPER-MARKER-C'),
      `status=${rInstallBound.status}, installedPublicB=${boundInstalledMd.includes('PUBLIC-MARKER-B')}`
    );
  }

  // ─── 组 5: 来源解析与 GH_HOST 主机绑定（用 skills@1.9.0 实际运行 --list 观察 Source 输出） ───
  // 注：不联网时 --list 在打印 "Source: ..." 后才进入 clone，可直接观察真实 parseSource 结果！
  {
    const rSlash = runSkills(
      skillsBin,
      ['add', 'owner/repo/skills/review#feature%2Ffoo', '--list'],
      { GH_HOST: 'github.com', GIT_TERMINAL_PROMPT: '0' }
    );
    const hasCanonicalUrl = rSlash.combined.includes('https://github.com/owner/repo.git');
    const hasDecodedRef = rSlash.combined.includes('feature/foo');
    const hasSubpath = rSlash.combined.includes('(skills/review)');
    record(
      'G5-SourceHost',
      'GH_HOST=github.com + shorthand#feature%2Ffoo parses github.com + ref=feature/foo + subpath',
      hasCanonicalUrl && hasDecodedRef && hasSubpath,
      `url=${hasCanonicalUrl}, ref=${hasDecodedRef}, subpath=${hasSubpath}`
    );

    const rGhe = runSkills(
      skillsBin,
      ['add', 'owner/repo/skills/review#feature%2Ffoo', '--list'],
      { GH_HOST: 'ghe.internal.example', GIT_TERMINAL_PROMPT: '0' }
    );
    const hijackedToGhe = rGhe.combined.includes('https://ghe.internal.example/owner/repo.git');
    record(
      'G5-SourceHost',
      'without GH_HOST=github.com override, GH_HOST redirects shorthand to enterprise host',
      hijackedToGhe,
      `hijackedToGhe=${hijackedToGhe}`
    );

    const rHashDir = runSkills(
      skillsBin,
      ['add', 'owner/repo/skills/a#b#main', '--list'],
      { GH_HOST: 'github.com', GIT_TERMINAL_PROMPT: '0' }
    );
    const hashDirBroken = !rHashDir.combined.includes('(skills/a#b)');
    record(
      'G5-SourceHost',
      'dir containing "#" is truncated by parseFragmentRef (confirms rejection rule)',
      hashDirBroken,
      `hashDirBroken=${hashDirBroken}`
    );
  }

  // ─── 组 6: POSIX shell 转义与 --skill='...' 内联参数 ───
  {
    const sentinel = join(workRoot, 'g6-injection-sentinel');
    const trickyNames = [
      '-foo',
      '--all',
      'hello world',
      "it's-a-skill",
      `$(touch ${sentinel})`,
      `\`touch ${sentinel}\``,
      `a;touch ${sentinel}|cat`,
    ];
    const repo = join(workRoot, 'g6-escape');
    const files = {};
    trickyNames.forEach((n, idx) => {
      files[`skills/s${idx}/SKILL.md`] = skillMd(n, `Tricky skill ${idx}`);
    });
    writeFiles(repo, files);

    // 6a: 确认空格分隔 --skill '-foo' 在 skills@1.9.0 参数解析报错
    const rSpaceDash = runSkills(skillsBin, ['add', repo, '--skill', '-foo', '--list']);
    record(
      'G6-Escape',
      'space-separated "--skill -foo" is rejected by CLI arg parser',
      rSpaceDash.status !== 0,
      `status=${rSpaceDash.status}`
    );

    // 6b: 确认通过真实 /bin/sh -c 执行 POSIX 单引号转义 + --skill='...' 无命令注入且能通过参数解析
    let allPassed = true;
    const failedCases = [];
    for (const name of trickyNames) {
      const cmd = `${quotePosix(skillsBin)} add ${quotePosix(repo)} --skill=${quotePosix(name)} --list`;
      const shRes = spawnSync('/bin/sh', ['-c', cmd], {
        encoding: 'utf8',
        env: { ...process.env, NO_COLOR: '1', CI: '1' },
        timeout: 30000,
      });
      const injected = existsSync(sentinel);
      if (shRes.status !== 0 || injected) {
        allPassed = false;
        failedCases.push(`${name}(status=${shRes.status},injected=${injected})`);
      }
    }
    record(
      'G6-Escape',
      'POSIX sh -c with single-quote escaping + --skill= passes all tricky names without injection',
      allPassed,
      allPassed ? `all ${trickyNames.length} cases passed` : `failed: ${failedCases.join(', ')}`
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  const totalCount = results.length;
  console.log(`\nSummary: ${passedCount}/${totalCount} passed`);

  // 输出报告文件到 dev-artifacts/skills-cli-verification-20261128/REPORT.md
  reportLines.push('# `skills@1.9.0` CLI 对照验证报告');
  reportLines.push('');
  reportLines.push(`- Date: 2026-11-28`);
  reportLines.push(`- CLI Baseline: \`skills@1.9.0\``);
  reportLines.push(`- Host FS case-sensitive: \`${isCaseSensitiveFs}\`（macOS APFS 默认大小写不敏感；字面量 \`SKILL.md\` 依据 \`src/skills.ts:47-55\` 大小写敏感文件系统语义）`);
  reportLines.push(`- Result: **${passedCount}/${totalCount} PASSED**`);
  reportLines.push('');
  reportLines.push('| Group | Case | Result | Detail |');
  reportLines.push('|---|---|---|---|');
  for (const r of results) {
    reportLines.push(`| ${r.group} | ${r.name} | ${r.passed ? 'PASS' : 'FAIL'} | \`${r.detail}\` |`);
  }
  writeFileSync(join(__dirname, 'REPORT.md'), reportLines.join('\n') + '\n', 'utf8');

  if (passedCount !== totalCount) {
    process.exitCode = 1;
  }
} finally {
  rmSync(workRoot, { recursive: true, force: true });
}

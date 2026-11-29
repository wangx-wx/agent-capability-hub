import { execFile } from "node:child_process";
import { promisify } from "node:util";
const execute = promisify(execFile);
export async function captureChanges(cwd: string) {
  const git = async (args: string[]) => (await execute("git", args, { cwd, timeout: 5000, maxBuffer: 4 * 1024 * 1024 })).stdout;
  try { await git(["rev-parse", "--show-toplevel"]); } catch { return { git: false }; }
  const head = await git(["rev-parse", "--verify", "HEAD"]).catch(() => "");
  const status = await git(["status", "--porcelain=v1"]);
  const patch = await git(head ? ["diff", "--binary", "HEAD"] : ["diff", "--binary"]);
  const stat = await git(head ? ["diff", "--stat", "HEAD"] : ["diff", "--stat"]);
  const untracked = (await git(["ls-files", "--others", "--exclude-standard", "-z"])).split("\0").filter(Boolean);
  return { git: true, head: head.trim(), status, patch: patch.slice(0, 262144), patchTruncated: patch.length > 262144, stat, untracked };
}

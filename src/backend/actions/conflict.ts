import type { Git } from "@/backend/git";
import type { ConflictFile, ConflictOperation, ConflictSide, ConflictState } from "@/backend/types";

const HEADS: Array<[ConflictOperation, string]> = [
  ["merge", "MERGE_HEAD"],
  ["cherry-pick", "CHERRY_PICK_HEAD"],
  ["revert", "REVERT_HEAD"],
  ["rebase", "REBASE_HEAD"]
];

async function currentOperation(git: Git): Promise<ConflictOperation | null> {
  const [onBranch, ...results] = await Promise.all([
    git.run(["symbolic-ref", "-q", "--short", "HEAD"]),
    ...HEADS.map(([, ref]) => git.run(["rev-parse", "-q", "--verify", ref]))
  ]);
  const active = HEADS.filter((_, index) => results[index]?.code === 0).map(([name]) => name);
  // 리베이스 중에는 HEAD 가 브랜치에서 떨어져 있다. 붙어 있으면 지난 REBASE_HEAD 가 남은 것이다.
  const rebasing = active.includes("rebase") && onBranch.code !== 0;
  return rebasing ? "rebase" : (active.find((name) => name !== "rebase") ?? null);
}

/** `ls-files -u` 의 단계 — 2 는 현재 쪽, 3 은 수신 쪽. */
async function unmergedFiles(git: Git): Promise<ConflictFile[]> {
  const files = new Map<string, ConflictFile>();
  for (const entry of (await git.raw(["ls-files", "-u", "-z"])).split("\0")) {
    const [meta, path] = entry.split("\t");
    if (meta === undefined || path === undefined) {
      continue;
    }
    const file = files.get(path) ?? { path, current: false, incoming: false };
    const stage = meta.split(" ")[2];
    file.current ||= stage === "2";
    file.incoming ||= stage === "3";
    files.set(path, file);
  }
  return [...files.values()];
}

export async function loadConflicts(git: Git): Promise<ConflictState | null> {
  const [operation, files] = await Promise.all([currentOperation(git), unmergedFiles(git)]);
  if (files.length === 0 && operation === null) {
    return null;
  }
  return { operation, files };
}

export async function takeSide(git: Git, file: ConflictFile, side: ConflictSide): Promise<void> {
  if (file[side]) {
    await git.raw(["checkout", side === "current" ? "--ours" : "--theirs", "--", file.path]);
    await markResolved(git, file.path);
  } else {
    await git.raw(["rm", "-q", "-f", "--", file.path]);
  }
}

export async function markResolved(git: Git, path: string): Promise<void> {
  await git.raw(["add", "--", path]);
}

export async function finishOperation(git: Git, operation: ConflictOperation): Promise<void> {
  await git.raw(
    operation === "merge"
      ? ["commit", "--no-edit", "--cleanup=strip"]
      : [operation, "--continue"]
  );
}

/** 병합에는 건너뛸 커밋이 없다. */
export async function skipOperation(git: Git, operation: ConflictOperation): Promise<void> {
  await git.raw([operation, "--skip"]);
}

export async function abortOperation(git: Git, operation: ConflictOperation): Promise<void> {
  await git.raw([operation, "--abort"]);
}
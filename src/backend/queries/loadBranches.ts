import type { Git } from "@/backend/git";
import type { QueryResult } from "@/backend/types";

type LoadBranchesInput = { repo: string; showRemoteBranches: boolean; hard: boolean };

function displayName(ref: string): string {
  return ref.startsWith("refs/heads/") ? ref.slice(11) : ref.slice(5);
}

export async function loadBranches(
  git: Git,
  { repo, showRemoteBranches, hard }: LoadBranchesInput
): Promise<QueryResult<"loadBranches">> {
  const scopes = showRemoteBranches ? ["refs/heads", "refs/remotes"] : ["refs/heads"];
  const [headResult, remoteResult, refResult] = await Promise.all([
    git.run(["symbolic-ref", "-q", "--short", "HEAD"]),
    git.run(["remote"]),
    git.run(["for-each-ref", "--sort=refname", "--format=%(refname)", ...scopes])
  ]);

  const all = refResult.stdout
    .split("\n")
    .map((line) => line.trim())
    .filter((ref) => ref !== "" && !/^refs\/remotes\/[^/]+\/HEAD$/.test(ref))
    .map(displayName);
  const current = headResult.code === 0 ? headResult.stdout.trim() : "";
  const head = all.includes(current) ? current : null;
  const branches = head === null ? all : [head, ...all.filter((name) => name !== head)];

  const remotes = remoteResult.stdout.split("\n").filter(Boolean);

  return { repo, branches, remotes, head, hard, isRepo: refResult.code === 0 };
}
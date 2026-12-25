import type { Git } from "@/backend/git";
import type { ActionPayload, PullMode } from "@/backend/types";

import { commitSquashed } from "./merge";

const PULL_ARGS: Record<PullMode, string[]> = {
  merge: ["--no-rebase", "--ff"],
  rebase: ["--rebase"],
  "ff-only": ["--no-rebase", "--ff-only"],
  "no-ff": ["--no-rebase", "--no-ff"],
  squash: ["--no-rebase", "--ff", "--squash"]
};

export async function fetch(git: Git, input: ActionPayload<"fetch">): Promise<void> {
  await git.raw([
    "fetch",
    ...(input.prune ? ["--prune"] : []),
    ...(input.prune && input.pruneTags ? ["--prune-tags"] : []),
    input.remote ?? "--all"
  ]);
}

export async function fetchIntoBranch(
  git: Git,
  input: ActionPayload<"fetchIntoBranch">
): Promise<void> {
  const ref = `refs/heads/${input.branchName}`;
  await git.raw([
    "fetch",
    ...(input.force ? ["--force"] : []),
    input.remote,
    `${ref}:${ref}`
  ]);
}

export async function pullBranch(git: Git, input: ActionPayload<"pullBranch">): Promise<void> {
  await git.raw([
    "pull",
    "--no-edit",
    ...PULL_ARGS[input.mode],
    input.remote,
    `refs/heads/${input.branchName}`
  ]);
  if (input.mode === "squash") {
    await commitSquashed(git);
  }
}

export async function pushBranch(git: Git, input: ActionPayload<"pushBranch">): Promise<void> {
  await git.raw([
    "push",
    ...(input.setUpstream ? ["--set-upstream"] : []),
    ...(input.mode === "normal" ? [] : [`--${input.mode}`]),
    input.remote,
    `refs/heads/${input.branchName}`
  ]);
}
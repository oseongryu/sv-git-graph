import type { Git } from "@/backend/git";
import type { ActionPayload } from "@/backend/types";

export async function createBranch(git: Git, input: ActionPayload<"createBranch">): Promise<void> {
  await git.raw(
    input.checkout
      ? ["checkout", "-b", input.branchName, input.commitHash, "--"]
      : ["branch", input.branchName, input.commitHash]
  );
}

export async function deleteBranch(git: Git, input: ActionPayload<"deleteBranch">): Promise<void> {
  await git.raw(["branch", input.forceDelete ? "-D" : "-d", input.branchName]);
  for (const remote of input.remotes) {
    await deleteRemoteBranch(git, { remote, branchName: input.branchName });
  }
}

export async function deleteRemoteBranch(
  git: Git,
  input: ActionPayload<"deleteRemoteBranch">
): Promise<void> {
  await git.raw(["push", "--delete", input.remote, `refs/heads/${input.branchName}`]);
}

export async function renameBranch(git: Git, input: ActionPayload<"renameBranch">): Promise<void> {
  await git.raw(["branch", "-m", input.oldName, input.newName]);
}

export async function checkoutBranch(
  git: Git,
  input: ActionPayload<"checkoutBranch">
): Promise<void> {
  if (input.remoteBranch === null) {
    await git.raw(["checkout", input.branchName, "--"]);
  } else {
    await git.raw(["checkout", "-b", input.branchName, input.remoteBranch, "--"]);
  }
}

export async function rebase(git: Git, input: ActionPayload<"rebase">): Promise<void> {
  await git.raw(["rebase", ...(input.ignoreDate ? ["--ignore-date"] : []), input.target]);
}
import type { Git } from "@/backend/git";
import type { ActionPayload } from "@/backend/types";

const mainline = (parentIndex: number) => (parentIndex > 0 ? ["-m", String(parentIndex)] : []);

export async function checkoutCommit(
  git: Git,
  input: ActionPayload<"checkoutCommit">
): Promise<void> {
  await git.raw(["checkout", input.commitHash, "--"]);
}

export async function cherrypickCommit(
  git: Git,
  input: ActionPayload<"cherrypickCommit">
): Promise<void> {
  await git.raw([
    "cherry-pick",
    ...(input.noCommit ? ["--no-commit"] : []),
    ...(input.recordOrigin ? ["-x"] : []),
    ...mainline(input.parentIndex),
    input.commitHash
  ]);
}

export async function dropCommit(git: Git, input: ActionPayload<"dropCommit">): Promise<void> {
  await git.raw(["rebase", `--onto=${input.commitHash}^`, input.commitHash]);
}

export async function revertCommit(
  git: Git,
  input: ActionPayload<"revertCommit">
): Promise<void> {
  await git.raw(["revert", "--no-edit", ...mainline(input.parentIndex), input.commitHash]);
}

export async function resetToCommit(
  git: Git,
  input: ActionPayload<"resetToCommit">
): Promise<void> {
  await git.raw(["reset", `--${input.resetMode}`, input.commitHash]);
}
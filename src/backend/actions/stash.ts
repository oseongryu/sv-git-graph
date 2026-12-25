import type { Git } from "@/backend/git";
import type { ActionPayload } from "@/backend/types";

/** 번호는 다른 곳에서 스태시를 만들면 밀리므로 실행 직전에 해시로 찾는다. */
async function selectorOf(git: Git, hash: string): Promise<string> {
  const index = (await git.raw(["stash", "list", "--format=%H"])).split("\n").indexOf(hash);
  if (index === -1) {
    throw new Error(window.l10n.stashMissing);
  }
  return `stash@{${index}}`;
}

export async function stashPush(git: Git, input: ActionPayload<"stashPush">): Promise<void> {
  await git.raw([
    "stash",
    "push",
    ...(input.includeUntracked ? ["--include-untracked"] : []),
    ...(input.message === "" ? [] : ["-m", input.message])
  ]);
}

export async function stashApply(git: Git, input: ActionPayload<"stashApply">): Promise<void> {
  await git.raw([
    "stash",
    input.pop ? "pop" : "apply",
    ...(input.reinstateIndex ? ["--index"] : []),
    await selectorOf(git, input.hash)
  ]);
}

export async function stashDrop(git: Git, input: ActionPayload<"stashDrop">): Promise<void> {
  await git.raw(["stash", "drop", await selectorOf(git, input.hash)]);
}

export async function stashBranch(git: Git, input: ActionPayload<"stashBranch">): Promise<void> {
  await git.raw(["stash", "branch", input.branchName, await selectorOf(git, input.hash)]);
}

export async function resetUncommitted(
  git: Git,
  input: ActionPayload<"resetUncommitted">
): Promise<void> {
  await git.raw(["reset", `--${input.resetMode}`, "HEAD"]);
}

export async function cleanUntracked(
  git: Git,
  input: ActionPayload<"cleanUntracked">
): Promise<void> {
  await git.raw(["clean", "-f", ...(input.directories ? ["-d"] : [])]);
}
import type { Git } from "@/backend/git";
import type { ActionPayload, MergeMode } from "@/backend/types";

const MODE_ARGS: Record<MergeMode, string[]> = {
  "no-ff": ["--no-ff"],
  ff: [],
  squash: ["--squash"],
  "no-commit": ["--no-ff", "--no-commit"]
};

/** squash 는 인덱스만 채우므로 커밋까지 이어서 한다. */
export async function commitSquashed(git: Git): Promise<void> {
  if ((await git.raw(["diff", "--cached", "--numstat", "HEAD"])) !== "") {
    await git.raw(["commit", "--no-edit", "--cleanup=strip"]);
  }
}

export async function merge(git: Git, input: ActionPayload<"merge">): Promise<void> {
  await git.raw(["merge", "--no-edit", ...MODE_ARGS[input.mode], input.target]);
  if (input.mode === "squash") {
    await commitSquashed(git);
  }
}
import type { Git } from "@/backend/git";
import type { ActionPayload } from "@/backend/types";

export async function addTag(git: Git, input: ActionPayload<"addTag">): Promise<void> {
  await git.raw([
    "tag",
    ...(input.lightweight ? [input.tagName] : ["-a", input.tagName, "-m", input.message]),
    input.commitHash
  ]);
  if (input.pushTo !== null) {
    await pushTag(git, { tagName: input.tagName, remote: input.pushTo });
  }
}

export async function deleteTag(git: Git, input: ActionPayload<"deleteTag">): Promise<void> {
  await git.raw(["tag", "-d", input.tagName]);
  if (input.remote !== null) {
    await git.raw(["push", "--delete", input.remote, `refs/tags/${input.tagName}`]);
  }
}

export async function pushTag(git: Git, input: ActionPayload<"pushTag">): Promise<void> {
  await git.raw(["push", input.remote, `refs/tags/${input.tagName}`]);
}
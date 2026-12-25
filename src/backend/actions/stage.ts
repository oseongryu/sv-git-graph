import type { Git } from "@/backend/git";
import type { GitFileChange } from "@/backend/types";

/** 호스트가 한 번에 받는 인자 수보다 작게 나눈다 */
const CHUNK = 50;

const EVERYTHING = ["."];

export type FileTarget = Array<GitFileChange> | "all";

function pathsOf(files: FileTarget): string[] {
  return files === "all"
    ? EVERYTHING
    : [...new Set(files.flatMap(({ oldFilePath, newFilePath }) => [oldFilePath, newFilePath]))];
}

async function inChunks(git: Git, args: string[], paths: string[]) {
  for (let at = 0; at < paths.length; at += CHUNK) {
    await git.raw([...args, "--", ...paths.slice(at, at + CHUNK)]);
  }
}

export const stageFiles = (git: Git, files: FileTarget) => inChunks(git, ["add"], pathsOf(files));

/** 첫 커밋 전에는 되돌릴 `HEAD` 가 없어 스테이지에서 뺀다. */
export const unstageFiles = (git: Git, files: FileTarget, hasHead: boolean) =>
  inChunks(git, hasHead ? ["reset", "-q", "HEAD"] : ["rm", "-q", "-f", "--cached"], pathsOf(files));

/** 스테이지한 내용은 남긴다. 추적하지 않는 파일은 지운다. */
export async function discardFiles(git: Git, files: Array<GitFileChange>): Promise<void> {
  await inChunks(git, ["checkout"], pathsOf(files.filter(({ untracked }) => !untracked)));
  await inChunks(git, ["clean", "-f"], pathsOf(files.filter(({ untracked }) => untracked)));
}

/** 메시지가 비어 있으면 지난 커밋의 것을 그대로 쓴다. */
export async function commitStaged(git: Git, message: string, amend: boolean): Promise<void> {
  await git.raw([
    "commit",
    ...(amend ? ["--amend"] : []),
    ...(message === "" ? ["--no-edit"] : ["-m", message])
  ]);
}
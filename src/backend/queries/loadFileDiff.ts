import type { Git } from "@/backend/git";
import type { GitFileChange } from "@/backend/types";
import { INDEX } from "@/backend/utils/string";

const MAX_FULL_LENGTH = 1_000_000;

function rangeOf({ from, to }: GitFileChange) {
  if (to === INDEX) {
    return ["--cached"];
  }
  return [from === INDEX ? null : from, to].filter((revision) => revision !== null);
}

/** unified diff. 파일 전체를 문맥으로 싣고, 너무 크면 바뀐 곳만 싣는다. */
export async function loadFileDiff(
  git: Git,
  file: GitFileChange,
  ignoreSpace: boolean
): Promise<string> {
  if (file.untracked) {
    const text = await git.readUntracked(file.newFilePath);
    if (text === null) {
      return "Binary files differ";
    }
    const lines = text.split("\n");
    if (lines.at(-1) === "") {
      lines.pop();
    }
    return [`@@ -0,0 +1,${lines.length} @@`, ...lines.map((line) => `+${line}`)].join("\n");
  }

  const diff = (context: number) =>
    git.raw([
      "diff",
      "--no-color",
      "--no-ext-diff",
      "--no-textconv",
      "--find-renames",
      ...(ignoreSpace ? ["--ignore-all-space"] : []),
      `--unified=${context}`,
      ...rangeOf(file),
      "--",
      ...new Set([file.oldFilePath, file.newFilePath])
    ]);

  const full = await diff(100000);
  return full.length > MAX_FULL_LENGTH ? diff(3) : full;
}
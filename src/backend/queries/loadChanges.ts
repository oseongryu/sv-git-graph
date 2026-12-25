import type { Git } from "@/backend/git";
import type {
  DateType,
  GitCommitDetails,
  GitFileChange,
  GitFileChangeType,
  QueryResult
} from "@/backend/types";
import { EMPTY_TREE } from "@/backend/utils/string";

type LoadChangesInput = {
  key: string;
  commitHash: string | null;
  from: string;
  to: string | null;
  untrackedHash: string | null;
  dateType: DateType;
};

async function commitInfo(git: Git, hash: string, dateType: DateType): Promise<GitCommitDetails> {
  const dateField = dateType === "Author Date" ? "%at" : "%ct";
  const format = ["%H", "%P", "%an", "%ae", dateField, "%cn", "%B"].join("%x00");
  const stdout = await git.raw(["show", "--quiet", `--format=${format}`, hash]);
  const [id = hash, parents = "", author = "", email = "", date = "0", committer = "", ...body] =
    stdout.split("\0");
  return {
    hash: id,
    parents: parents.split(" ").filter(Boolean),
    author,
    email,
    date: Number(date),
    committer,
    body: body.join("\0").trimEnd()
  };
}

/** `--raw --numstat -z` 는 `:모드… 상태` 묶음 뒤에 `추가\t삭제\t경로` 묶음이 이어진다. */
function parseChanges(output: string, from: string, to: string | null): GitFileChange[] {
  const tokens = output.split("\0");
  const files = new Map<string, GitFileChange>();

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (token.startsWith(":")) {
      const status = token.split(" ")[4]?.[0];
      const oldFilePath = tokens[++i] ?? "";
      const newFilePath = status === "R" ? (tokens[++i] ?? "") : oldFilePath;
      files.set(newFilePath, {
        oldFilePath,
        newFilePath,
        type: (status === "T" ? "M" : status) as GitFileChangeType,
        additions: null,
        deletions: null,
        from,
        to,
        untracked: false
      });
      continue;
    }

    const [additions, deletions, path] = token.split("\t");
    if (additions === undefined || deletions === undefined || path === undefined) {
      continue;
    }
    const file = files.get(path === "" ? (tokens[(i += 2)] ?? "") : path);
    if (file !== undefined && additions !== "-") {
      file.additions = Number(additions);
      file.deletions = Number(deletions);
    }
  }

  return [...files.values()];
}

async function changesBetween(git: Git, from: string, to: string | null) {
  const output = await git.raw([
    "diff",
    "--raw",
    "--numstat",
    "-z",
    "--no-ext-diff",
    "--no-textconv",
    "--find-renames",
    "--diff-filter=AMDRT",
    from,
    ...(to === null ? [] : [to]),
    "--"
  ]);
  return parseChanges(output, from, to);
}

async function untrackedFiles(git: Git, from: string): Promise<GitFileChange[]> {
  const output = await git.raw(["ls-files", "--others", "--exclude-standard", "-z"]);
  return output
    .split("\0")
    .filter(Boolean)
    .map((path) => ({
      oldFilePath: path,
      newFilePath: path,
      type: "A",
      additions: null,
      deletions: null,
      from,
      to: null,
      untracked: true
    }));
}

export async function loadChanges(
  git: Git,
  input: LoadChangesInput
): Promise<QueryResult<"loadChanges">> {
  const { key, commitHash, from, to, untrackedHash, dateType } = input;
  const [details, tracked, extra] = await Promise.all([
    commitHash === null ? null : commitInfo(git, commitHash, dateType),
    changesBetween(git, from, to),
    to === null
      ? untrackedFiles(git, from)
      : untrackedHash === null
        ? []
        : changesBetween(git, EMPTY_TREE, untrackedHash)
  ]);
  return { key, details, files: [...tracked, ...extra] };
}
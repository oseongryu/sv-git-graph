import type { Git } from "@/backend/git";
import { loadWorking } from "@/backend/queries/loadWorking";

import type {
  DateType,
  GitCommitNode,
  GitLogEntry,
  GitRefData,
  QueryResult
} from "@/backend/types";

const eolRegex = /\r\n|\r|\n/g;
const gitLogSeparator = "XX7Nal-YARtTpjCikii9nJxER19D6diSyk-AWkPb";

type LoadCommitsInput = {
  branches: string[];
  maxCommits: number;
  showRemoteBranches: boolean;
  hard: boolean;
  dateType: DateType;
  showUncommittedChanges: boolean;
};

async function getRefs(git: Git, showRemoteBranches: boolean): Promise<GitRefData> {
  const args = ["show-ref"];
  if (!showRemoteBranches) {
    args.push("--heads", "--tags");
  }
  args.push("-d", "--head");
  const stdout = await git.query(args);
  if (stdout === null) {
    return { head: null, refs: [] };
  }
  const refData: GitRefData = { head: null, refs: [] };
  const lines = stdout.split(eolRegex);
  for (const line of lines.slice(0, -1)) {
    const parts = line.split(" ");
    if (parts.length < 2) {
      continue;
    }
    const hash = parts.shift()!;
    const ref = parts.join(" ");
    if (ref.startsWith("refs/heads/")) {
      refData.refs.push({ hash, name: ref.substring(11), type: "head" });
    } else if (ref.startsWith("refs/tags/")) {
      refData.refs.push({
        hash,
        name: ref.endsWith("^{}") ? ref.substring(10, ref.length - 3) : ref.substring(10),
        type: "tag"
      });
    } else if (/^refs\/remotes\/[^/]+\/HEAD$/.test(ref)) {
      continue;
    } else if (ref.startsWith("refs/remotes/")) {
      refData.refs.push({ hash, name: ref.substring(13), type: "remote" });
    } else if (ref === "HEAD") {
      refData.head = hash;
    }
  }
  return refData;
}

function parseLog(stdout: string): GitLogEntry[] {
  const commits: GitLogEntry[] = [];
  for (const line of stdout.split(eolRegex)) {
    const [hash, parents, author, email, date, message] = line.split(gitLogSeparator);
    if (
      hash === undefined ||
      parents === undefined ||
      author === undefined ||
      email === undefined ||
      date === undefined ||
      message === undefined
    ) {
      continue;
    }
    commits.push({
      hash,
      parentHashes: parents.split(" ").filter(Boolean),
      author,
      email,
      date: parseInt(date),
      message
    });
  }
  return commits;
}

const logFormat = (dateType: DateType) =>
  "--format=" +
  ["%H", "%P", "%an", "%ae", dateType === "Author Date" ? "%at" : "%ct", "%s"].join(
    gitLogSeparator
  );

async function getLog(git: Git, input: LoadCommitsInput, extra: string[]): Promise<GitLogEntry[]> {
  const { branches, maxCommits, showRemoteBranches, dateType } = input;
  const base = ["log", `--max-count=${maxCommits + 1}`, logFormat(dateType), "--date-order"];
  if (branches.length > 0) {
    const refs = branches.map((name) =>
      name.startsWith("remotes/") ? `refs/${name}` : `refs/heads/${name}`
    );
    return parseLog((await git.query([...base, ...refs, "--"])) ?? "");
  }

  const all = ["--branches", "--tags", ...(showRemoteBranches ? ["--remotes"] : [])];
  const stdout =
    (await git.query([...base, ...all, "HEAD", ...extra, "--"])) ??
    (await git.query([...base, ...all, "--"]));
  return parseLog(stdout ?? "");
}

/** 순번이 곧 `stash@{n}` 이다 — `%gd` 는 `log.date` 설정에 따라 날짜로 바뀐다. */
async function getStashes(git: Git, dateType: DateType): Promise<GitLogEntry[]> {
  const stdout = await git.query(["stash", "list", logFormat(dateType)]);
  return parseLog(stdout ?? "").map((entry, index) => {
    const [baseHash = "", , untrackedHash = null] = entry.parentHashes;
    return {
      ...entry,
      parentHashes: [baseHash],
      stash: { hash: entry.hash, selector: `stash@{${index}}`, baseHash, untrackedHash }
    };
  });
}

/** 바탕 커밋보다 위, 그중 날짜 순서에 맞는 자리에 넣는다. */
function insertStashes(commits: GitLogEntry[], stashes: GitLogEntry[]): GitLogEntry[] {
  const result = [...commits];
  for (const stash of stashes.toReversed()) {
    const base = result.findIndex((commit) => commit.hash === stash.parentHashes[0]);
    if (base !== -1) {
      const older = result.findIndex((commit) => commit.date <= stash.date);
      result.splice(older === -1 ? base : Math.min(older, base), 0, stash);
    }
  }
  return result;
}

/** 나머지 칸은 요청을 그대로 되돌려 주는 것이라 메시지 층이 채운다. */
type LoadCommitsResult = Omit<
  QueryResult<"loadCommits">,
  "repo" | "branches" | "maxCommits"
>;

export async function loadCommits(git: Git, input: LoadCommitsInput): Promise<LoadCommitsResult> {
  const { maxCommits, showRemoteBranches, hard, dateType, showUncommittedChanges } = input;

  const [log, refData, stashes, workingTree] = await Promise.all([
    getLog(git, input, []),
    getRefs(git, showRemoteBranches),
    getStashes(git, dateType),
    loadWorking(git)
  ]);

  let loaded = log;
  if (input.branches.length === 0 && stashes.length > 0) {
    const known = new Set(log.map((commit) => commit.hash));
    const oldest = log.length > maxCommits ? (log.at(-1)?.date ?? 0) : 0;
    const orphans = stashes
      .filter((stash) => !known.has(stash.parentHashes[0]!) && stash.date >= oldest)
      .map((stash) => stash.parentHashes[0]!);
    if (orphans.length > 0) {
      loaded = await getLog(git, input, orphans);
    }
  }

  const moreCommitsAvailable = loaded.length > maxCommits;
  const entries = insertStashes(loaded.slice(0, maxCommits), stashes);
  const showsHead = entries.some((commit) => commit.hash === refData.head);
  const uncommittedChanges = showsHead && showUncommittedChanges ? workingTree.changes : 0;

  if (uncommittedChanges > 0 && refData.head !== null) {
    // The webview names this row, so that the name is localized.
    entries.unshift({
      hash: "*",
      parentHashes: [refData.head],
      author: "*",
      email: "",
      date: Math.round(Date.now() / 1000),
      message: ""
    });
  }

  const nodes = new Map<string, GitCommitNode>(
    entries.map((entry) => [
      entry.hash,
      {
        ...entry,
        refs: entry.stash
          ? [{ hash: entry.hash, name: entry.stash.selector, type: "stash" as const }]
          : []
      }
    ])
  );
  for (const ref of refData.refs) {
    nodes.get(ref.hash)?.refs.push(ref);
  }

  return {
    commits: [...nodes.values()],
    head: refData.head,
    moreCommitsAvailable,
    hard,
    uncommittedChanges,
    tracking: workingTree.tracking,
    working: { staged: workingTree.staged, unstaged: workingTree.unstaged }
  };
}
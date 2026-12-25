/* Git Data Model Types */

export type GitRef = {
  hash: string;
  name: string;
  type: "head" | "tag" | "remote" | "stash";
};

export type GitRefData = {
  head: string | null;
  refs: GitRef[];
};

export type GitStash = {
  hash: string;
  /** `stash@{0}` 처럼 git 에 넘기는 이름 */
  selector: string;
  baseHash: string;
  /** 미추적 파일을 담은 커밋 */
  untrackedHash: string | null;
};

export type GitLogEntry = {
  hash: string;
  parentHashes: string[];
  author: string;
  email: string;
  date: number;
  message: string;
  stash?: GitStash;
};

export type GitCommitNode = GitLogEntry & { refs: GitRef[] };

/** 현재 브랜치가 따라가는 원격 브랜치와의 차이. */
export type GitTracking = { upstream: string; ahead: number; behind: number };

export type GitFileChange = {
  oldFilePath: string;
  newFilePath: string;
  type: GitFileChangeType;
  additions: number | null;
  deletions: number | null;
  /** 커밋이거나 `INDEX` */
  from: string;
  /** `null` 이면 작업 트리, `INDEX` 면 스테이지 */
  to: string | null;
  untracked: boolean;
};

/** 스테이지한 변경과 하지 않은 변경. 충돌한 파일은 `ConflictState` 에 있다. */
export type GitWorking = { staged: GitFileChange[]; unstaged: GitFileChange[] };

export type GitCommitDetails = {
  hash: string;
  parents: string[];
  author: string;
  email: string;
  date: number;
  committer: string;
  body: string;
};

export type GitTagDetails = {
  annotated: boolean;
  tagger: string;
  email: string;
  date: number;
  message: string;
};

export type GitFileChangeType = "A" | "M" | "D" | "R";
export type DateType = "Author Date" | "Commit Date";
export type GitResetMode = "soft" | "mixed" | "hard";
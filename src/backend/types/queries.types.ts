import type {
  GitCommitDetails,
  GitCommitNode,
  GitFileChange,
  GitTagDetails,
  GitTracking,
  GitWorking
} from "./git.types";

type QueryPayloads = {
  loadChanges: {
    request: {
      repo: string;
      /** 응답이 지금 열린 화면의 것인지 가르는 표식 */
      key: string;
      /** 정보를 함께 읽을 커밋. 비교·작업 트리면 `null` */
      commitHash: string | null;
      from: string;
      to: string | null;
      untrackedHash: string | null;
    };
    response: { key: string; details: GitCommitDetails | null; files: GitFileChange[] | null };
  };
  loadBranches: {
    request: { repo: string; showRemoteBranches: boolean; hard: boolean };
    response: {
      repo: string;
      branches: string[];
      remotes: string[];
      head: string | null;
      hard: boolean;
      isRepo: boolean;
    };
  };
  loadCommits: {
    request: {
      repo: string;
      /** 비어 있으면 모든 브랜치 */
      branches: string[];
      maxCommits: number;
      showRemoteBranches: boolean;
      hard: boolean;
    };
    response: {
      repo: string;
      branches: string[];
      maxCommits: number;
      commits: GitCommitNode[];
      head: string | null;
      moreCommitsAvailable: boolean;
      hard: boolean;
      /** Number of unsaved changes. `0` when the uncommitted row is absent. */
      uncommittedChanges: number;
      tracking: GitTracking | null;
      working: GitWorking;
    };
  };
  tagDetails: {
    request: { repo: string; tagName: string };
    response: { tagName: string; tag: GitTagDetails | null };
  };
};

export type QueryRequest = {
  [K in keyof QueryPayloads]: { command: K } & QueryPayloads[K]["request"];
}[keyof QueryPayloads];

export type QueryResponse = {
  [K in keyof QueryPayloads]: { command: K } & QueryPayloads[K]["response"];
}[keyof QueryPayloads];

export type QueryResult<T extends keyof QueryPayloads> = QueryPayloads[T]["response"];
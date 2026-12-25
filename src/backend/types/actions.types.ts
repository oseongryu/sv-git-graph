import type { GitResetMode } from "./git.types";

export type GitCommandStatus = string | null;

export type MergeMode = "no-ff" | "ff" | "squash" | "no-commit";
export type PullMode = "merge" | "rebase" | "ff-only" | "no-ff" | "squash";
export type PushMode = "normal" | "force-with-lease" | "force";

type ActionPayloads = {
  addTag: {
    tagName: string;
    commitHash: string;
    lightweight: boolean;
    message: string;
    pushTo: string | null;
  };
  checkoutBranch: { branchName: string; remoteBranch: string | null };
  checkoutCommit: { commitHash: string };
  cherrypickCommit: {
    commitHash: string;
    parentIndex: number;
    recordOrigin: boolean;
    noCommit: boolean;
  };
  cleanUntracked: { directories: boolean };
  createBranch: { commitHash: string; branchName: string; checkout: boolean };
  deleteBranch: { branchName: string; forceDelete: boolean; remotes: string[] };
  deleteRemoteBranch: { remote: string; branchName: string };
  deleteTag: { tagName: string; remote: string | null };
  dropCommit: { commitHash: string };
  fetch: { remote: string | null; prune: boolean; pruneTags: boolean };
  fetchIntoBranch: { remote: string; branchName: string; force: boolean };
  merge: { target: string; mode: MergeMode };
  pullBranch: { remote: string; branchName: string; mode: PullMode };
  pushBranch: { remote: string; branchName: string; setUpstream: boolean; mode: PushMode };
  pushTag: { tagName: string; remote: string };
  rebase: { target: string; ignoreDate: boolean };
  renameBranch: { oldName: string; newName: string };
  resetToCommit: { commitHash: string; resetMode: GitResetMode };
  resetUncommitted: { resetMode: GitResetMode };
  revertCommit: { commitHash: string; parentIndex: number };
  stashApply: { hash: string; pop: boolean; reinstateIndex: boolean };
  stashBranch: { hash: string; branchName: string };
  stashDrop: { hash: string };
  stashPush: { message: string; includeUntracked: boolean };
};

export type ActionRequest = {
  [K in keyof ActionPayloads]: { command: K; repo: string } & ActionPayloads[K];
}[keyof ActionPayloads];

export type ActionResponse = {
  [K in keyof ActionPayloads]: { command: K; status: GitCommandStatus };
}[keyof ActionPayloads];

export type ActionPayload<T extends keyof ActionPayloads> = ActionPayloads[T];
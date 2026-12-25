import { batch } from "@preact/signals";

import type { ActionRequest } from "@/backend/types";
import { EMPTY_TREE } from "@/backend/utils/string";
import { vscode } from "@/host/local";
import { UNCOMMITTED_CHANGES } from "@/webview/constants";
import {
  branchList,
  changes,
  commitHead,
  commitList,
  conflicts,
  detailsTarget,
  headBranch,
  hostError,
  loadedCommits,
  maxCommits,
  moreCommitsAvailable,
  remoteList,
  repoStates,
  selectedBranches,
  selectedRepo,
  showRemoteBranch,
  tracking,
  uncommittedChanges,
  working
} from "@/webview/lib/stores";
import { closeLoosePreview, closeTabs, workingBases } from "@/webview/lib/tabs";
import { getWebviewConfig } from "@/webview/lib/webview-config";
import type { ActionCommand, DetailsTarget } from "@/webview/types";

export {
  closeContextMenu,
  closeDialog,
  openContextMenu,
  openErrorDialog,
  openFormDialog,
  openInfoDialog,
  openMenuBelow,
  openRunningDialog,
  reopenMenu
} from "./overlay";

function requestBranches(repo: string) {
  vscode.postMessage({
    command: "loadBranches",
    repo,
    showRemoteBranches: showRemoteBranch.value,
    hard: true
  });
}

/** 브랜치 목록을 받기 전에는 보내지 않는다 — 받으면 `selectBranches` 가 보낸다. */
function requestCommits() {
  const repo = selectedRepo.value;
  const branches = selectedBranches.value;
  if (repo !== undefined && branches !== undefined) {
    vscode.postMessage({
      command: "loadCommits",
      repo,
      branches,
      maxCommits: maxCommits.value,
      showRemoteBranches: showRemoteBranch.value,
      hard: true
    });
  }
}

function clearCommits() {
  commitList.value = undefined;
  commitHead.value = null;
  moreCommitsAvailable.value = false;
  uncommittedChanges.value = 0;
  tracking.value = null;
  maxCommits.value = getWebviewConfig().initialLoadCommits;
  loadedCommits.value = 0;
  closeDetails();
}

export function selectRepo(repo: string) {
  if (repo === selectedRepo.value) {
    return;
  }

  batch(() => {
    selectedRepo.value = repo;
    branchList.value = undefined;
    headBranch.value = null;
    remoteList.value = [];
    selectedBranches.value = undefined;
    conflicts.value = null;
    working.value = null;
    hostError.value = null;
    closeTabs(() => true);
    clearCommits();
  });

  document.title = `Git Graph - ${repo.split("/").pop()}`;
  requestBranches(repo);
}

export function selectBranches(branches: Array<string>) {
  batch(() => {
    selectedBranches.value = branches;
    clearCommits();
  });
  requestCommits();
}

/** Resize the columns of the commit table, while the user drags a boundary. */
export function setColumnWidths(widths: Array<number>) {
  const repo = selectedRepo.value;
  if (repo === undefined) {
    return;
  }

  repoStates.value = {
    ...repoStates.value,
    [repo]: { ...repoStates.value[repo], columnWidths: widths }
  };
}

/** Resize the columns of the commit table, and keep the widths for the next session. */
export function saveColumnWidths(widths: Array<number>) {
  const repo = selectedRepo.value;
  if (repo === undefined) {
    return;
  }

  setColumnWidths(widths);
  const state = repoStates.value[repo];
  if (state === undefined) {
    return;
  }
  vscode.postMessage({
    command: "saveRepoState",
    repo,
    state
  });
}

export function setShowRemoteBranch(value: boolean) {
  showRemoteBranch.value = value;
  refresh();
}

export function loadMoreCommits() {
  maxCommits.value += getWebviewConfig().loadMoreCommits;
  requestCommits();
}

export function refresh() {
  const repo = selectedRepo.value;
  if (repo !== undefined) {
    requestBranches(repo);
    requestCommits();
  }
}

export function closeDetails() {
  batch(() => {
    detailsTarget.value = null;
    changes.value = null;
    closeLoosePreview();
  });
}

const keyOf = ({ hash, compareWith }: DetailsTarget) => `${hash}:${compareWith ?? ""}`;

/** 두 커밋 중 목록에서 아래에 있는 쪽이 비교의 바탕이다. */
export function detailsRange({ hash, compareWith }: DetailsTarget) {
  const commits = commitList.value ?? [];
  const row = (value: string) => commits.findIndex((commit) => commit.hash === value);
  const [newer, older] =
    compareWith === null || row(hash) < row(compareWith) ? [hash, compareWith] : [compareWith, hash];
  const to = newer === UNCOMMITTED_CHANGES ? null : newer;
  const parent = to === null ? "HEAD" : (commits[row(newer)]?.parentHashes[0] ?? EMPTY_TREE);
  return { from: older ?? parent, to };
}

function requestDetails(target: DetailsTarget) {
  const repo = selectedRepo.value;
  if (repo === undefined) {
    return;
  }
  const { from, to } = detailsRange(target);
  const single = target.compareWith === null;
  const commit = commitList.value?.find(({ hash }) => hash === target.hash);
  vscode.postMessage({
    command: "loadChanges",
    repo,
    key: keyOf(target),
    commitHash: single ? to : null,
    from,
    to,
    untrackedHash: (single ? commit?.stash?.untrackedHash : null) ?? null
  });
}

export function openDetails(hash: string, compareWith: string | null = null) {
  const target = { hash, compareWith };
  detailsTarget.value = target;
  requestDetails(target);
}

export const isOpenDetails = (key: string) =>
  detailsTarget.value !== null && keyOf(detailsTarget.value) === key;

/** 상세와 상관없이 작업 트리를 보이는 탭을 위해 목록을 읽는 요청의 `key` 머리 */
export const TAB_CHANGES = "tabs:";

function requestTabChanges() {
  const repo = selectedRepo.value;
  const target = detailsTarget.value;
  const details = target === null ? null : detailsRange(target);
  for (const from of repo === undefined ? [] : workingBases()) {
    if (details === null || details.to !== null || details.from !== from) {
      vscode.postMessage({
        command: "loadChanges",
        repo: repo!,
        key: TAB_CHANGES + from,
        commitHash: null,
        from,
        to: null,
        untrackedHash: null
      });
    }
  }
}

/** 새 목록을 받은 뒤 — 사라진 행의 상세는 닫고, 작업 트리의 상세와 탭은 다시 읽는다. */
export function syncDetails() {
  requestTabChanges();
  const target = detailsTarget.value;
  if (target === null) {
    return;
  }
  const hashes = new Set(commitList.value?.map(({ hash }) => hash));
  if (!hashes.has(target.hash)) {
    closeDetails();
  } else if (target.compareWith !== null && !hashes.has(target.compareWith)) {
    openDetails(target.hash);
  } else if (detailsRange(target).to === null) {
    requestDetails(target);
  }
}

/** 행을 누르면 상세를 여닫고, `compare` 면 열려 있는 커밋과 비교한다. */
export function selectCommit(hash: string, compare: boolean) {
  const target = detailsTarget.value;
  if (target === null || (!compare && target.hash !== hash)) {
    openDetails(hash);
  } else if (target.hash === hash) {
    closeDetails();
  } else {
    openDetails(target.hash, target.compareWith === hash ? null : hash);
  }
}

export function scrollToCommit(hash: string, block: ScrollLogicalPosition = "center") {
  document.querySelector(`tr[data-hash="${CSS.escape(hash)}"]`)?.scrollIntoView({ block });
}

/** Ask the editor to run a git command on the selected repo. */
export function runAction(command: ActionCommand) {
  const repo = selectedRepo.value;
  if (repo === undefined) {
    return;
  }

  vscode.postMessage({ ...command, repo } as ActionRequest);
}

export function requestTagDetails(tagName: string) {
  const repo = selectedRepo.value;
  if (repo !== undefined) {
    vscode.postMessage({ command: "tagDetails", repo, tagName });
  }
}
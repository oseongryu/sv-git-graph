import { computed, signal } from "@preact/signals";

import type {
  ConflictState,
  GitCommitNode,
  GitFileChange,
  GitTracking,
  GitWorking,
  QueryResult
} from "@/backend/types";
import type { GitRepoSet } from "@/types";
import type { ContextMenuState, DetailsTarget, DialogState } from "@/webview/types";
import { isColumnWidths } from "@/webview/utils/columns";

export const selectedRepo = signal<string | undefined>(undefined);
export const branchList = signal<Array<string> | undefined>(undefined);
export const headBranch = signal<string | null>(null);
export const remoteList = signal<Array<string>>([]);
/** 현재 브랜치에 업스트림이 없으면 `null` */
export const tracking = signal<GitTracking | null>(null);

export const commitList = signal<Array<GitCommitNode> | undefined>(undefined);
/** Hash of the commit that HEAD points to, or `null` when the repo has no commit. */
export const commitHead = signal<string | null>(null);
export const moreCommitsAvailable = signal<boolean>(false);
/** Number of unsaved changes. `0` when the uncommitted row is absent. */
export const uncommittedChanges = signal<number>(0);

/** 읽기 전이면 `null` */
export const working = signal<GitWorking | null>(null);

/** 상세가 열린 행. 닫혀 있으면 `null` */
export const detailsTarget = signal<DetailsTarget | null>(null);
/** `detailsTarget` 의 내용. 읽는 중이면 `null` */
export const changes = signal<QueryResult<"loadChanges"> | null>(null);

/** The open context menu, or `null` when none is open. Only one opens at a time. */
export const contextMenu = signal<ContextMenuState | null>(null);
/** The open dialog, or `null` when none is open. Only one opens at a time. */
export const dialog = signal<DialogState | null>(null);

/**
 * Menu key of the element whose context menu or dialog is open. The element
 * highlights itself while it owns one of the two.
 */
export const activeSource = computed(() => {
  const menu = contextMenu.value;
  if (menu !== null) {
    return menu.source;
  }

  const open = dialog.value;
  return open !== null && open.kind === "form" ? open.source : null;
});

/** State the editor keeps per repo. `lib/handler/load-repo.ts` refreshes it. */
export const repoStates = signal<GitRepoSet>({});

/**
 * Widths of the resizable columns of the selected repo, or `null` while the
 * browser sizes the table itself.
 */
export const columnWidths = computed(() => {
  const repo = selectedRepo.value;
  const widths = repo === undefined ? null : (repoStates.value[repo]?.columnWidths ?? null);

  return isColumnWidths(widths) ? widths : null;
});

/** 마지막으로 고른 파일. 내용은 읽는 대로 `lib/tabs.ts` 의 탭에 들어온다. */
export const previewFile = signal<GitFileChange | null>(null);

export const conflicts = signal<ConflictState | null>(null);
export const conflictBusy = signal(false);
export const hostError = signal<string | null>(null);

/** 그래프에 보일 브랜치. 비어 있으면 전부, 목록을 받기 전이면 `undefined` */
export const selectedBranches = signal<Array<string> | undefined>(undefined);
export const showRemoteBranch = signal<boolean>(true);
export const maxCommits = signal<number>(0);
/** 지금 목록을 받아 온 요청의 `maxCommits` */
export const loadedCommits = signal<number>(0);

export function initializeStores(initialLoadCommits: number): void {
  maxCommits.value = initialLoadCommits;
}
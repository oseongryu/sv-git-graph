import { batch, computed, signal } from "@preact/signals";

import type { GitCommitNode } from "@/backend/types";
import { UNCOMMITTED_CHANGES } from "@/webview/constants";
import { openDetails, scrollToCommit } from "@/webview/lib/actions";
import { commitList, detailsTarget } from "@/webview/lib/stores";
import { getCommitDate } from "@/webview/utils/date";

export const findOpen = signal(false);
export const findQuery = signal("");
export const findCase = signal(false);
export const findRegex = signal(false);
/** 지금 서 있는 결과의 커밋 */
export const findCurrent = signal<string | null>(null);

/** 찾기가 닫혔거나 비었으면 `null`, 정규식이 틀렸으면 `undefined` */
export const findPattern = computed(() => {
  if (!findOpen.value || findQuery.value === "") {
    return null;
  }
  const query = findQuery.value;
  const source = findRegex.value ? query : query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  try {
    return new RegExp(source, findCase.value ? "u" : "iu");
  } catch {
    return undefined;
  }
});

function matches(commit: GitCommitNode, pattern: RegExp) {
  return [
    commit.message,
    commit.author,
    commit.hash,
    getCommitDate(commit.date).value,
    ...commit.refs.map((ref) => ref.name)
  ].some((text) => pattern.test(text));
}

export const findMatches = computed<Array<string>>(() => {
  const pattern = findPattern.value;
  return pattern
    ? (commitList.value ?? [])
        .filter((commit) => commit.hash !== UNCOMMITTED_CHANGES && matches(commit, pattern))
        .map((commit) => commit.hash)
    : [];
});

export const findMatchSet = computed(() => new Set(findMatches.value));

function goTo(hash: string | undefined) {
  findCurrent.value = hash ?? null;
  if (hash !== undefined) {
    scrollToCommit(hash);
  }
}

export function openFind() {
  findOpen.value = true;
}

export function closeFind() {
  batch(() => {
    findOpen.value = false;
    findCurrent.value = null;
  });
}

/** 조건이 바뀌면 서 있던 결과를 지키고, 결과에서 빠졌으면 첫 결과로 간다. */
export function changeFind(change: () => void) {
  batch(change);
  const current = findCurrent.value;
  if (current === null || !findMatchSet.value.has(current)) {
    goTo(findMatches.value[0]);
  }
}

export function stepFind(step: 1 | -1) {
  const all = findMatches.value;
  if (all.length === 0) {
    return;
  }
  const at = all.indexOf(findCurrent.value ?? "");
  const next = all[at === -1 ? 0 : (at + step + all.length) % all.length];
  goTo(next);
  if (next !== undefined && detailsTarget.value !== null) {
    openDetails(next);
  }
}
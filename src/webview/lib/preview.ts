import type { GitFileChange } from "@/backend/types";
import { INDEX } from "@/backend/utils/string";
import { detailsRange } from "@/webview/lib/actions";
import { isBinary } from "@/webview/lib/menus";
import { preferences } from "@/webview/lib/preferences";
import { changes, detailsTarget, previewFile, working } from "@/webview/lib/stores";
import {
  activeTab,
  isStageFile,
  openDiff,
  openEmpty,
  previewPlace,
  syncWorkingTabs
} from "@/webview/lib/tabs";
import { buildFileTree, flattenTree, listFiles } from "@/webview/utils/fileTree";

/** 목록에 보이는 순서로 늘어놓는다. */
const ordered = (files: Array<GitFileChange>) =>
  flattenTree(preferences.fileList.value ? listFiles(files) : buildFileTree(files));

/** 상세에 보이는, 비교할 수 있는 파일들. */
const comparableFiles = () =>
  ordered(changes.value?.files ?? []).filter((file) => !isBinary(file));

/** `shown` 을 연 목록의 파일들 */
function siblings(shown: GitFileChange | null) {
  if (shown === null || !isStageFile(shown)) {
    return comparableFiles();
  }
  return ordered((shown.to === INDEX ? working.value?.staged : working.value?.unstaged) ?? []);
}

/** `shown` 이 목록의 `listed` 를 연 것인지. 그 커밋의 파일을 작업 트리와 비교한 것도 친다. */
export function isSameChange(shown: GitFileChange | null, listed: GitFileChange) {
  return (
    shown !== null &&
    shown.newFilePath === listed.newFilePath &&
    ((shown.from === listed.from && shown.to === listed.to) || shown.from === listed.to)
  );
}

type Neighbours = Record<"previous" | "next", GitFileChange | undefined>;

export function neighbours(): Neighbours {
  const tab = activeTab.value;
  const shown = tab?.kind === "diff" ? tab.file : null;
  const files = siblings(shown);
  const at = files.findIndex((file) => isSameChange(shown, file));
  return at === -1
    ? { previous: undefined, next: undefined }
    : { previous: files[at - 1], next: files[at + 1] };
}

export function stepFile(step: 1 | -1) {
  const { previous, next } = neighbours();
  const file = step === 1 ? next : previous;
  if (file !== undefined) {
    openDiff(file);
  }
}

/** 상세의 파일 목록을 새로 받은 뒤 — 열린 탭과 패널을 새 목록에 맞춘다. */
export function followPreview() {
  const tab = activeTab.value;
  const inPanel = previewPlace.value !== "tab";
  const stage = tab?.kind === "diff" && tab.file !== null && isStageFile(tab.file);
  const following = inPanel && tab?.kind === "diff" && !tab.pinned && !stage;

  if (detailsTarget.value !== null) {
    const { from, to } = detailsRange(detailsTarget.value);
    if (to === null) {
      syncWorkingTabs(from, changes.value?.files ?? [], following ? tab : null);
    }
  }
  if (!inPanel || stage || tab?.kind === "conflict" || (!following && !preferences.autoPreview.value)) {
    return;
  }

  const files = comparableFiles();
  const path = previewFile.value?.newFilePath;
  const file = files.find(({ newFilePath }) => newFilePath === path) ?? files[0];
  if (file !== undefined) {
    openDiff(file, { follow: true });
  } else if (following) {
    openEmpty();
  }
}
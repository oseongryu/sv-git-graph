import {
  closeDetails,
  openDetails,
  refresh,
  scrollToCommit
} from "@/webview/lib/actions";
import { closeFind, openFind } from "@/webview/lib/find";
import { stepFile } from "@/webview/lib/preview";
import { focusMessage } from "@/webview/lib/scm";
import { canUseScm, scmShown, toggleScm } from "@/webview/lib/scm-panel";
import {
  commitHead,
  commitList,
  contextMenu,
  detailsTarget,
  dialog,
  previewFile
} from "@/webview/lib/stores";
import {
  activate,
  activeTab,
  closeSettings,
  closeTab,
  graphCovered,
  openSettings,
  settingsFront,
  settingsOpen,
  stepTab,
  tabs
} from "@/webview/lib/tabs";
import { canOpenTerminal, newTerminal, toggleTerminal } from "@/webview/lib/terminals";
import { hasCtrl } from "@/webview/utils/keys";

export function goToHead() {
  if (commitHead.value !== null) {
    scrollToCommit(commitHead.value);
  }
}

let lastStash: string | null = null;

function stepStash(step: 1 | -1) {
  const stashes = (commitList.value ?? []).filter((commit) => commit.stash !== undefined);
  if (stashes.length === 0) {
    return;
  }
  const at = stashes.findIndex((commit) => commit.hash === lastStash);
  const next = at === -1 ? (step === 1 ? 0 : stashes.length - 1) : at + step;
  lastStash = stashes[(next + stashes.length) % stashes.length]!.hash;
  if (detailsTarget.value === null) {
    scrollToCommit(lastStash);
  } else {
    openDetails(lastStash);
  }
}

/** 상세가 열린 행을 옮긴다. `related` 면 목록 순서가 아니라 부모·자식으로 간다. */
function stepDetails(step: 1 | -1, related: boolean) {
  const commits = commitList.value ?? [];
  const row = commits.findIndex((commit) => commit.hash === detailsTarget.value?.hash);
  const current = commits[row];
  if (current === undefined) {
    return;
  }
  const next = !related
    ? commits[row + step]
    : step === 1
      ? commits.find((commit) => commit.hash === current.parentHashes[0])
      : commits.findLast((commit) => commit.parentHashes[0] === current.hash);
  if (next !== undefined) {
    openDetails(next.hash);
  }
}

const isField = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches("input, select, textarea, [role=separator]");

const inside = (target: EventTarget | null, selector: string) =>
  target instanceof Element && target.closest(selector) !== null;

/** 파일 탭에서는 그래프로 돌아가고, 아니면 미리보기 패널부터 하나씩 닫는다. */
function dismiss() {
  if (graphCovered.value) {
    activate(null);
  } else if (activeTab.value !== null) {
    closeTab(activeTab.value.key);
  } else if (detailsTarget.value !== null) {
    closeDetails();
  } else {
    closeFind();
  }
}

/** 탭을 닫거나 옮기는 키면 처리하고 `true`. 열린 파일이 없으면 브라우저에 맡긴다. */
function onTabKey(event: KeyboardEvent) {
  const active = activeTab.value;
  const hasTabs = tabs.value.length > 0 || settingsOpen.value;
  if (event.code === "KeyW" && !event.shiftKey && settingsFront.value) {
    closeSettings();
  } else if (event.code === "KeyW" && !event.shiftKey && active !== null) {
    closeTab(active.key);
  } else if (event.key === "Tab" && hasTabs) {
    stepTab(event.shiftKey ? -1 : 1);
  } else if ((event.key === "PageUp" || event.key === "PageDown") && hasTabs) {
    stepTab(event.key === "PageUp" ? -1 : 1);
  } else {
    return false;
  }
  event.preventDefault();
  return true;
}

function onScmKey(event: KeyboardEvent) {
  if (event.code === "KeyB" && !event.shiftKey) {
    toggleScm();
  } else if (event.code === "KeyG" && event.shiftKey) {
    if (!scmShown()) {
      toggleScm();
    }
    requestAnimationFrame(focusMessage);
  } else {
    return false;
  }
  event.preventDefault();
  return true;
}

/** 파일 목록에서 화살표로 옮긴다. 초점도 고른 파일을 따라간다. */
function stepFocusedFile(step: 1 | -1) {
  stepFile(step);
  const path = previewFile.value?.newFilePath ?? "";
  document
    .querySelector<HTMLElement>(`[data-files] [data-path="${CSS.escape(path)}"]`)
    ?.focus({ preventScroll: true });
}

export function onShortcut(event: KeyboardEvent) {
  const ctrl = hasCtrl(event);
  if (ctrl && event.code === "KeyR" && !event.shiftKey) {
    event.preventDefault();
    refresh();
    return;
  }
  if (event.defaultPrevented || dialog.value !== null || contextMenu.value !== null) {
    return;
  }
  if (ctrl && !event.altKey && event.code === "Backquote" && canOpenTerminal()) {
    event.preventDefault();
    if (event.shiftKey) {
      void newTerminal();
    } else {
      toggleTerminal();
    }
    return;
  }
  if (ctrl && !event.altKey && !event.shiftKey && event.code === "Comma") {
    event.preventDefault();
    openSettings();
    return;
  }
  if (inside(event.target, "[data-terminal]")) {
    if (ctrl && event.key === "Tab") {
      onTabKey(event);
    }
    return;
  }
  if (event.key === "Escape") {
    if (!inside(event.target, "[data-commit-message]")) {
      dismiss();
    }
    return;
  }
  if (ctrl && !event.altKey && canUseScm() && onScmKey(event)) {
    return;
  }

  if (ctrl && !event.altKey && onTabKey(event)) {
    return;
  }

  const arrow = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : null;
  if (event.altKey) {
    if (arrow !== null && activeTab.value?.kind === "diff") {
      event.preventDefault();
      stepFile(arrow);
    }
    return;
  }
  if (settingsFront.value && ctrl && event.code === "KeyF") {
    event.preventDefault();
    document.querySelector<HTMLInputElement>("[data-settings] input")?.select();
    return;
  }
  // 미리보기 안에서는 브라우저의 찾기와 스크롤을 그대로 쓴다.
  if (graphCovered.value || inside(event.target, "[data-preview]")) {
    return;
  }

  if (ctrl) {
    switch (event.code) {
      case "KeyF":
        event.preventDefault();
        openFind();
        document.querySelector<HTMLInputElement>("[data-find]")?.select();
        return;
      case "KeyH":
        event.preventDefault();
        goToHead();
        return;
      case "KeyS":
        event.preventDefault();
        stepStash(event.shiftKey ? -1 : 1);
        return;
    }
  }
  if (isField(event.target) || arrow === null || detailsTarget.value === null) {
    return;
  }

  event.preventDefault();
  if (!ctrl && activeTab.value?.kind === "diff" && inside(event.target, "[data-files]")) {
    stepFocusedFile(arrow);
  } else {
    stepDetails(arrow, ctrl);
  }
}
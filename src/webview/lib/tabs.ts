import { batch, computed, signal } from "@preact/signals";

import type { ConflictFile, GitFileChange, GitWorking } from "@/backend/types";
import { INDEX } from "@/backend/utils/string";
import { vscode } from "@/host/local";
import type { Preferences, PreviewPlace, ResponseViewDiff } from "@/types";
import { preferences } from "@/webview/lib/preferences";
import { scmShown, scmWidth, windowWidth } from "@/webview/lib/scm-panel";
import { previewFile, selectedRepo } from "@/webview/lib/stores";

/** `pinned` 가 아니면 다음에 여는 파일이 그 자리를 이어받는다. */
type TabBase = { key: string; pinned: boolean };
/** `diff` 는 unified diff 원문이고, 보일 파일이 없는 빈 창이면 `file` 이 `null` 이다. */
export type DiffTab = TabBase & { kind: "diff"; file: GitFileChange | null; diff: string };
export type ConflictTab = TabBase & { kind: "conflict"; file: ConflictFile };
export type Tab = DiffTab | ConflictTab;

/** 그래프 자리가 이보다 좁으면 오른쪽 대신 아래에 연다. */
const NARROW_WIDTH = 720;
const narrow = computed(
  () => windowWidth.value - (scmShown() ? scmWidth(windowWidth.value) : 0) <= NARROW_WIDTH
);

export const previewPlace = computed<PreviewPlace>(() => {
  const place = preferences.previewPlace.value;
  return place === "right" && narrow.value ? "bottom" : place;
});

export const tabs = signal<Array<Tab>>([]);
/** 그래프가 앞에 있으면 `null` */
const frontKey = signal<string | null>(null);

/** 보고 있는 탭. 패널에는 그래프 탭이 없어서 열린 탭이 있으면 늘 하나를 보인다. */
export const activeTab = computed<Tab | null>(
  () =>
    tabs.value.find((tab) => tab.key === frontKey.value) ??
    (previewPlace.value === "tab" ? null : (tabs.value.at(-1) ?? null))
);

/** 그래프 곁에 열린 패널의 자리. 없으면 `null` */
export const panelPlace = computed(() =>
  previewPlace.value === "tab" || activeTab.value === null ? null : previewPlace.value
);

/** 설정 탭. 미리보기를 패널로 보아도 늘 그래프와 나란한 탭으로 연다 */
export const settingsOpen = signal(false);
export const settingsFront = signal(false);
/** 설정을 열 때 보일 항목 */
export const settingsTarget = signal<keyof Preferences | null>(null);

/** 파일 탭이나 설정이 그래프를 가리고 있다 */
export const graphCovered = computed(
  () => settingsFront.value || (previewPlace.value === "tab" && activeTab.value !== null)
);

export const diffKey = ({ from, to, newFilePath }: GitFileChange) =>
  `diff:${from}:${to ?? ""}:${newFilePath}`;

const SETTINGS_KEY = "settings";

export const conflictKey = (path: string) => `conflict:${path}`;

/** 최근에 본 순서. 탭을 닫으면 바로 앞에 보던 것으로 돌아간다. */
let recent: Array<string | null> = [null];

const scrollTops = new Map<string, number>();

export const keptScroll = (key: string) => scrollTops.get(key);

function keepScroll() {
  const body = document.querySelector("[data-preview-body]");
  const tab = activeTab.value;
  if (body !== null && tab !== null) {
    scrollTops.set(tab.key, body.scrollTop);
  }
}

function dropScrolls() {
  const keys = new Set(tabs.value.map(({ key }) => key));
  [...scrollTops.keys()].filter((key) => !keys.has(key)).forEach((key) => scrollTops.delete(key));
}

function bringToFront(key: string | null) {
  if (key === null || previewPlace.value === "tab") {
    settingsFront.value = false;
  }
  recent = [key, ...recent.filter((other) => other !== key)];
  frontKey.value = key;
  const tab = activeTab.value;
  if (tab?.kind === "diff") {
    previewFile.value = tab.file;
  }
}

export function openSettings(target: keyof Preferences | null = null) {
  keepScroll();
  batch(() => {
    settingsOpen.value = true;
    settingsFront.value = true;
    settingsTarget.value = target;
  });
}

export function closeSettings() {
  batch(() => {
    settingsOpen.value = false;
    settingsFront.value = false;
  });
}

/** `null` 이면 그래프를 앞으로 가져온다. */
export function activate(key: string | null) {
  if (key === null && previewPlace.value !== "tab") {
    settingsFront.value = false;
    return;
  }
  keepScroll();
  bringToFront(key);
}

function put(tab: Tab, front: boolean) {
  const list = tabs.value;
  const same = list.findIndex(({ key }) => key === tab.key);
  const slot = same !== -1 || tab.pinned ? same : list.findIndex(({ pinned }) => !pinned);
  batch(() => {
    keepScroll();
    if (slot === -1) {
      tabs.value = [...list, tab];
    } else {
      const pinned = tab.pinned || (same !== -1 && list[slot]!.pinned);
      tabs.value = list.with(slot, { ...tab, pinned });
    }
    if (front) {
      bringToFront(tab.key);
    }
  });
  dropScrolls();
}

export function pinTab(key: string) {
  tabs.value = tabs.value.map((tab) => (tab.key === key ? { ...tab, pinned: true } : tab));
}

export function closeTabs(drop: (tab: Tab) => boolean) {
  const left = tabs.value.filter((tab) => !drop(tab));
  if (left.length === tabs.value.length) {
    return;
  }
  const isLeft = (key: string | null) => left.some((tab) => tab.key === key);
  batch(() => {
    recent = recent.filter((key) => key === null || isLeft(key));
    if (!isLeft(frontKey.value)) {
      const inSettings = settingsFront.value;
      keepScroll();
      bringToFront(recent[0] ?? null);
      settingsFront.value = inSettings;
    }
    tabs.value = left;
    if (previewPlace.value !== "tab") {
      const tab = activeTab.value;
      previewFile.value = tab?.kind === "diff" ? tab.file : null;
    }
  });
  dropScrolls();
}

export const closeTab = (key: string) => closeTabs((tab) => tab.key === key);

/** 상세를 닫으면 그 옆 패널에 임시로 띄운 비교도 닫는다. */
export function closeLoosePreview() {
  if (previewPlace.value !== "tab") {
    closeTabs(
      (tab) => tab.kind === "diff" && !tab.pinned && (tab.file === null || !isStageFile(tab.file))
    );
  }
}

export function stepTab(step: 1 | -1) {
  const keys: Array<string | null> = tabs.value.map(({ key }) => key);
  if (previewPlace.value === "tab" || (settingsOpen.value && keys.length === 0)) {
    keys.unshift(null);
  }
  if (settingsOpen.value) {
    keys.push(SETTINGS_KEY);
  }
  const at = keys.indexOf(settingsFront.value ? SETTINGS_KEY : (activeTab.value?.key ?? null));
  const next = keys[(at + step + keys.length) % keys.length];
  if (next === SETTINGS_KEY) {
    openSettings();
  } else if (next !== undefined) {
    activate(next);
  }
}

/** 설정이 패널까지 가린다. 사용자가 파일을 열면 설정을 뒤로 보낸다. */
function uncoverPanel() {
  if (previewPlace.value !== "tab") {
    settingsFront.value = false;
  }
}

export function openConflict(file: ConflictFile) {
  uncoverPanel();
  put({ kind: "conflict", key: conflictKey(file.path), pinned: false, file }, true);
}

/** 보일 파일이 없는 빈 미리보기 */
export function openEmpty() {
  put({ kind: "diff", key: "diff:", pinned: false, file: null, diff: "" }, true);
}

/** `follow` 는 사용자가 연 것이 아니라 목록이 바뀌어 따라가는 것 */
type OpenOptions = { pinned: boolean; front: boolean; follow: boolean };

/** 탭을 새로 여는 요청. 여기 없는 응답은 열린 탭을 다시 읽은 것이다. */
const opening = new Map<GitFileChange, OpenOptions>();

function readDiff(file: GitFileChange) {
  const repo = selectedRepo.value;
  if (repo !== undefined) {
    const ignoreSpace = preferences.diffIgnoreSpace.value;
    vscode.postMessage({ command: "viewDiff", repo, file, ignoreSpace });
  }
}

export function openDiff(file: GitFileChange, options: Partial<OpenOptions> = {}) {
  const { pinned = false, front = true, follow = false } = options;
  const key = diffKey(file);
  const isOpen = tabs.value.some((tab) => tab.key === key);
  if (front) {
    previewFile.value = file;
    if (!follow) {
      uncoverPanel();
    }
  }
  if (!isOpen) {
    opening.set(file, { pinned, front, follow });
    readDiff(file);
    return;
  }
  if (pinned) {
    pinTab(key);
  }
  if (front) {
    activate(key);
  }
  if (file.to === null || isStageFile(file)) {
    readDiff(file);
  }
}

/** 새로 여는 파일을 읽지 못했으면 `false` */
export function receiveDiff({ repo, file, ignoreSpace, diff }: ResponseViewDiff): boolean {
  const options = opening.get(file);
  if (repo !== selectedRepo.value) {
    opening.delete(file);
    return true;
  }
  if (ignoreSpace !== preferences.diffIgnoreSpace.value) {
    readDiff(file);
    return true;
  }
  opening.delete(file);

  const superseded = options?.front === true && previewFile.value !== file;
  if (diff === null) {
    if (options?.front === true && !superseded) {
      const tab = activeTab.value;
      previewFile.value = tab?.kind === "diff" ? tab.file : null;
    }
    return options === undefined;
  }

  const key = diffKey(file);
  if (tabs.value.some((tab) => tab.key === key)) {
    tabs.value = tabs.value.map((tab) =>
      tab.kind === "diff" && tab.key === key ? { ...tab, file, diff } : tab
    );
  }
  if (options !== undefined && !superseded) {
    put({ kind: "diff", key, pinned: options.pinned, file, diff }, options.front);
  }
  return true;
}

/** 소스 제어에서 연, 스테이지를 한쪽에 둔 비교인지 */
export const isStageFile = ({ from, to }: GitFileChange) => from === INDEX || to === INDEX;

function workingFile(tab: Tab) {
  return tab.kind === "diff" && tab.file?.to === null && !isStageFile(tab.file) ? tab.file : null;
}

/** 작업 트리를 보이는 탭들이 바탕으로 삼은 커밋 */
export function workingBases() {
  return new Set(
    tabs.value.flatMap((tab) => {
      const file = workingFile(tab);
      return file === null ? [] : [file.from];
    })
  );
}

/** 작업 트리의 새 목록에 맞춰 탭을 다시 읽고, 변경이 사라진 파일의 탭은 닫는다. */
export function syncWorkingTabs(from: string, files: Array<GitFileChange>, except: Tab | null) {
  const gone = new Set<string>();
  for (const tab of tabs.value) {
    const shown = workingFile(tab);
    if (shown !== null && shown.from === from && tab !== except) {
      const file = files.find(({ newFilePath }) => newFilePath === shown.newFilePath);
      if (file === undefined) {
        gone.add(tab.key);
      } else {
        readDiff(file);
      }
    }
  }
  closeTabs(({ key }) => gone.has(key));
}

/** 탭을 닫지 않고 그 자리에서 다른 비교로 바꾼다. */
function swapFile(tab: DiffTab, file: GitFileChange) {
  const key = diffKey(file);
  const rename = (other: string | null) => (other === tab.key ? key : other);
  batch(() => {
    keepScroll();
    scrollTops.set(key, scrollTops.get(tab.key) ?? 0);
    tabs.value = tabs.value.map((other) => (other === tab ? { ...tab, key, file } : other));
    recent = recent.map(rename);
    frontKey.value = rename(frontKey.value);
    if (previewFile.value === tab.file) {
      previewFile.value = file;
    }
  });
  dropScrolls();
  readDiff(file);
}

/** 스테이지를 보이는 탭을 새 목록에 맞춘다. 스테이지를 오간 파일은 옮겨 간 쪽을 보인다. */
export function syncStageTabs({ staged, unstaged }: GitWorking) {
  const gone = new Set<string>();
  for (const tab of tabs.value) {
    if (tab.kind !== "diff" || tab.file === null || !isStageFile(tab.file)) {
      continue;
    }
    const path = tab.file.newFilePath;
    const [own, other] = tab.file.to === INDEX ? [staged, unstaged] : [unstaged, staged];
    const file = own.find(({ newFilePath }) => newFilePath === path);
    const moved = other.find(({ newFilePath }) => newFilePath === path);
    if (file !== undefined) {
      readDiff(file);
    } else if (moved !== undefined && !tabs.value.some(({ key }) => key === diffKey(moved))) {
      swapFile(tab, moved);
    } else {
      gone.add(tab.key);
    }
  }
  closeTabs(({ key }) => gone.has(key));
}

preferences.diffIgnoreSpace.subscribe(() => {
  for (const tab of tabs.peek()) {
    if (tab.kind === "diff" && tab.file !== null) {
      readDiff(tab.file);
    }
  }
});
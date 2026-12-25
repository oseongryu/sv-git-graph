import { batch, computed, effect, signal } from "@preact/signals";

import { hostInit } from "@/host/init";
import { host } from "@/host/transport";
import { preferences } from "@/webview/lib/preferences";
import type { TerminalView } from "@/webview/lib/terminal-view";
import { createTerminalView } from "@/webview/lib/terminal-view";

import { openHere, reload, report } from "./store";

export type TerminalTab = {
  view: TerminalView;
  project: string;
  /** 새 세션이나 갈래는 어느 세션이 될지 모른다 */
  session: string | null;
  label: string;
};

export const tabs = signal<Array<TerminalTab>>([]);
/** 보고 있는 터미널. `null` 이면 탭 자리에서는 세션 관리 화면이 앞에 있고, 아래 자리에서는 터미널이 숨어 있다 */
export const activeTab = signal<TerminalTab | null>(null);
/** 설정 탭. 터미널을 아래에 붙여도 세션 관리와 나란한 탭으로 연다 */
export const settingsOpen = signal(false);
export const settingsFront = signal(false);
/** 아래에 붙인 터미널을 창 가득 키웠다 */
export const terminalFull = signal(false);

export const atBottom = () => preferences.claudeTerminalPlace.value === "bottom";

/** 탭 자리에서는 설정 탭이 앞에 오면 터미널이 가려진다 */
export const terminalShown = computed(
  () => activeTab.value !== null && (atBottom() || !settingsFront.value)
);
/** 터미널이 세션 관리와 설정을 덮고 있다 */
export const covered = computed(
  () => activeTab.value !== null && (atBottom() ? terminalFull.value : !settingsFront.value)
);

export const shells = () => hostInit().terminal?.shells ?? [];
export const canOpenTerminal = () => shells().length > 0;

function defaultShell() {
  const chosen = preferences.terminalShell.value;
  return (shells().find(({ id }) => id === chosen) ?? shells()[0])!.id;
}

/** 숨기기 전에 보던 터미널 */
let last: TerminalTab | null = null;

effect(() => {
  openHere.value = new Set(tabs.value.flatMap((tab) => (tab.session === null ? [] : [tab.session])));
});

effect(() => {
  last = activeTab.value ?? last;
  if (activeTab.value === null) {
    terminalFull.value = false;
  }
});

const inTerminal = () => document.activeElement?.closest("[data-terminal]") != null;
const focusTab = (tab: TerminalTab) => requestAnimationFrame(() => tab.view.focus());
const focusList = () =>
  requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-list]")?.focus());

function bringToFront(tab: TerminalTab) {
  batch(() => {
    activeTab.value = tab;
    if (!atBottom()) {
      settingsFront.value = false;
    }
  });
}

type Launch = {
  /** 이미 떠 있는 셸이면 그 id */
  id?: string;
  repo: string;
  shell: string;
  project: string;
  session: string | null;
  label: string;
  fork?: boolean;
};

async function add({ id, repo, shell, project, session, label, fork = false }: Launch) {
  const launch = { project, ...(session !== null && { session }), ...(fork && { fork: "1" }) };
  const view: TerminalView = await createTerminalView({
    repo,
    shell,
    launch,
    ...(id !== undefined && { id }),
    onEnd: () => remove(tab)
  });
  const tab: TerminalTab = { view, project, session: fork ? null : session, label };
  tabs.value = [...tabs.value, tab];
  bringToFront(tab);
}

function remove(tab: TerminalTab) {
  const at = tabs.value.indexOf(tab);
  if (at === -1) {
    return;
  }
  const rest = tabs.value.filter((other) => other !== tab);
  const focused = inTerminal();
  tab.view.dispose();
  tabs.value = rest;
  if (last === tab) {
    last = null;
  }
  if (activeTab.value === tab) {
    activeTab.value = rest[Math.min(at, rest.length - 1)] ?? null;
  }
  if (focused) {
    const next = terminalShown.value ? activeTab.value : null;
    if (next === null) {
      focusList();
    } else {
      focusTab(next);
    }
  }
  void reload();
}

export const closeTab = remove;

export function selectTab(tab: TerminalTab) {
  bringToFront(tab);
  focusTab(tab);
}

/** 세션 관리 화면을 앞에 둔다. 아래에 붙인 터미널은 숨기지 않는다 */
export function showManage() {
  batch(() => {
    settingsFront.value = false;
    if (atBottom()) {
      terminalFull.value = false;
    } else {
      activeTab.value = null;
    }
  });
  focusList();
}

/** 터미널은 끝내지 않고 가린다 */
export function hideTerminal() {
  const focused = inTerminal();
  activeTab.value = null;
  if (focused) {
    focusList();
  }
}

export function showTerminal() {
  const tab =
    activeTab.value ?? (last !== null && tabs.value.includes(last) ? last : tabs.value.at(-1));
  if (tab !== undefined) {
    selectTab(tab);
  }
}

/** 보이는데 다른 곳에 초점이 있으면 가리지 않고 초점만 옮긴다 */
export function toggleTerminal() {
  if (terminalShown.value && inTerminal()) {
    hideTerminal();
  } else {
    showTerminal();
  }
}

export function toggleFull() {
  terminalFull.value = !terminalFull.value;
  if (activeTab.value !== null) {
    focusTab(activeTab.value);
  }
}

/** 고를 설정이 없으면 열지 않는다 */
export function openSettings() {
  if (!canOpenTerminal()) {
    return;
  }
  batch(() => {
    settingsOpen.value = true;
    settingsFront.value = true;
    terminalFull.value = false;
  });
}

export function closeSettings() {
  batch(() => {
    settingsOpen.value = false;
    settingsFront.value = false;
  });
  if (activeTab.value !== null && !atBottom()) {
    focusTab(activeTab.value);
  } else {
    focusList();
  }
}

/** 이 창에 이미 열려 있으면 그 탭을 앞에 둔다. `session` 이 `null` 이면 새 세션이다 */
export async function openInTerminal(
  project: string,
  session: string | null,
  label: string,
  fork = false
) {
  const open = fork || session === null ? undefined : tabs.value.find((tab) => tab.session === session);
  if (open !== undefined) {
    selectTab(open);
    return;
  }
  try {
    await add({ repo: "", shell: defaultShell(), project, session, label, fork });
    requestAnimationFrame(() => activeTab.value?.view.focus());
  } catch (error) {
    report(error);
  }
}

/** 창을 닫았다 다시 열면 떠 있던 터미널을 잇는다 */
export async function restoreTerminals() {
  if (!canOpenTerminal()) {
    return;
  }
  try {
    const running = await host.call("terminals", null);
    for (const { id, repo, shell, label, claude } of running) {
      if (claude !== undefined) {
        const session = claude.session ?? null;
        await add({ id, repo, shell, project: claude.project, session, label: label ?? repo });
      }
    }
    activeTab.value = atBottom() ? (tabs.value.at(-1) ?? null) : null;
  } catch (error) {
    report(error);
  }
}

matchMedia("(prefers-color-scheme: light)").addEventListener("change", () =>
  tabs.value.forEach((tab) => tab.view.retheme())
);

window.addEventListener("beforeunload", (event) => {
  if (tabs.value.length > 0) {
    event.preventDefault();
  }
});
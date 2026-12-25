import { effect, signal } from "@preact/signals";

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
/** `null` 이면 세션 관리 화면이 앞에 있다 */
export const activeTab = signal<TerminalTab | null>(null);

const shells = () => hostInit().terminal?.shells ?? [];
export const canOpenTerminal = () => shells().length > 0;

function defaultShell() {
  const chosen = preferences.terminalShell.value;
  return (shells().find(({ id }) => id === chosen) ?? shells()[0])!.id;
}

effect(() => {
  openHere.value = new Set(tabs.value.flatMap((tab) => (tab.session === null ? [] : [tab.session])));
});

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
  activeTab.value = tab;
}

function remove(tab: TerminalTab) {
  const at = tabs.value.indexOf(tab);
  if (at === -1) {
    return;
  }
  const rest = tabs.value.filter((other) => other !== tab);
  tab.view.dispose();
  tabs.value = rest;
  if (activeTab.value === tab) {
    activeTab.value = rest[Math.min(at, rest.length - 1)] ?? null;
  }
  void reload();
}

export const closeTab = remove;

export function selectTab(tab: TerminalTab | null) {
  activeTab.value = tab;
  requestAnimationFrame(() => tab?.view.focus());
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
    activeTab.value = null;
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
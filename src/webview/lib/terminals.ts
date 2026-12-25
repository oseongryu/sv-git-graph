import { signal } from "@preact/signals";

import { hostInit } from "@/host/local";
import { host } from "@/host/transport";
import { focusMain } from "@/webview/lib/focus";
import { preferences } from "@/webview/lib/preferences";
import { hostError, selectedRepo } from "@/webview/lib/stores";
import type { TerminalView } from "@/webview/lib/terminal-view";
import { createTerminalView } from "@/webview/lib/terminal-view";

export const terminals = signal<Array<TerminalView>>([]);
export const activeTerminal = signal<TerminalView | null>(null);
export const terminalShown = signal(false);
export const terminalFull = signal(false);

export const shells = () => hostInit().terminal?.shells ?? [];
export const canOpenTerminal = () => shells().length > 0;

function defaultShell() {
  const chosen = preferences.terminalShell.value;
  return (shells().find(({ id }) => id === chosen) ?? shells()[0])!.id;
}

const isFocused = () => document.activeElement?.closest("[data-terminal]") != null;
const focusTerminal = () => requestAnimationFrame(() => activeTerminal.value?.focus());

async function add(options: { id?: string; repo: string; shell: string }) {
  const view: TerminalView = await createTerminalView({ ...options, onEnd: () => remove(view) });
  terminals.value = [...terminals.value, view];
  activeTerminal.value = view;
}

function remove(view: TerminalView) {
  const at = terminals.value.indexOf(view);
  if (at === -1) {
    return;
  }
  const rest = terminals.value.filter((other) => other !== view);
  const focused = isFocused();
  view.dispose();
  terminals.value = rest;
  if (activeTerminal.value === view) {
    activeTerminal.value = rest[Math.min(at, rest.length - 1)] ?? null;
  }
  if (rest.length === 0) {
    hideTerminal(focused);
  } else if (focused) {
    focusTerminal();
  }
}

function report(error: unknown) {
  hostError.value = error instanceof Error ? error.message : String(error);
}

let opening = false;

export async function newTerminal(shell = defaultShell()) {
  const repo = selectedRepo.value;
  if (opening || repo === undefined) {
    return;
  }
  opening = true;
  try {
    await add({ repo, shell });
    terminalShown.value = true;
    focusTerminal();
  } catch (error) {
    report(error);
  } finally {
    opening = false;
  }
}

/** 띄운 셸이 없으면 하나 띄운다. */
export function showTerminal() {
  if (terminals.value.length === 0) {
    void newTerminal();
    return;
  }
  terminalShown.value = true;
  focusTerminal();
}

/** 셸은 그대로 두고 가린다. */
export function hideTerminal(focused = isFocused()) {
  terminalShown.value = false;
  terminalFull.value = false;
  if (focused) {
    focusMain();
  }
}

/** 보이는데 다른 곳에 초점이 있으면 닫지 않고 초점만 옮긴다. */
export function toggleTerminal() {
  if (terminalShown.value && isFocused()) {
    hideTerminal();
  } else {
    showTerminal();
  }
}

export function toggleFull() {
  terminalFull.value = !terminalFull.value;
  focusTerminal();
}

export function selectTerminal(view: TerminalView) {
  activeTerminal.value = view;
  focusTerminal();
}

export const closeTerminal = remove;

/** 창을 닫았다 다시 열면 떠 있던 셸을 잇는다. */
export async function restoreTerminals() {
  if (!canOpenTerminal()) {
    return;
  }
  try {
    for (const running of await host.call("terminals", null)) {
      await add(running);
    }
    terminalShown.value ||= terminals.value.length > 0;
  } catch (error) {
    report(error);
  }
}

matchMedia("(prefers-color-scheme: light)").addEventListener("change", () =>
  terminals.value.forEach((view) => view.retheme())
);
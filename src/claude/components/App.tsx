import { useEffect } from "preact/hooks";

import { SettingsEditor } from "@/webview/components/settings/SettingsEditor";
import { Button } from "@/webview/components/ui/Button";
import { ContextMenu } from "@/webview/components/ui/ContextMenu";
import { Dialog } from "@/webview/components/ui/Dialog";
import { IconButton } from "@/webview/components/ui/IconButton";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { Loading } from "@/webview/components/ui/Loading";
import { Splitter } from "@/webview/components/ui/Splitter";
import {
  scrollTabs,
  TAB_CLASS,
  TAB_LIST_CLASS,
  TabCloseButton,
  TabFrame
} from "@/webview/components/ui/Tab";
import { preferences, savePreferences } from "@/webview/lib/preferences";
import { contextMenu, dialog, hostError } from "@/webview/lib/stores";
import { hasCtrl, keyLabel } from "@/webview/utils/keys";

import { fill } from "../format";
import { settingGroups } from "../settings";
import { checkedIds, focused, index, progress, reload, TRASH, view } from "../store";
import { text } from "../strings";
import {
  activeTab,
  atBottom,
  canOpenTerminal,
  closeSettings,
  covered,
  hideTerminal,
  openSettings,
  selectTab,
  settingsFront,
  settingsOpen,
  showManage,
  showTerminal,
  tabs,
  terminalShown,
  toggleTerminal
} from "../terminals";
import { SessionDetail } from "./SessionDetail";
import { SessionList } from "./SessionList";
import { Sidebar } from "./Sidebar";
import { TerminalPanel, TerminalTabItem } from "./TerminalPanel";
import { TrashView } from "./TrashView";

const SIDEBAR_MIN = 180;
const SIDEBAR_MAX = 420;
const DETAIL_MIN = 0.25;
const DETAIL_MAX = 0.7;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

function SettingsTab({ active }: { active: boolean }) {
  return (
    <TabFrame active={active}>
      <button
        type="button"
        role="tab"
        aria-selected={active}
        class={`${TAB_CLASS} pr-1 pl-3`}
        onClick={openSettings}
        onMouseDown={(event) => event.button === 1 && event.preventDefault()}
        onAuxClick={(event) => event.button === 1 && closeSettings()}
      >
        <LineIcon name="settings" class="size-3.5 shrink-0 text-muted" />
        <span>{window.l10n.settings}</span>
      </button>
      <TabCloseButton
        active={active}
        label={window.l10n.tabClose}
        shortcut={keyLabel(" (Ctrl+W)")}
        onClick={closeSettings}
      />
    </TabFrame>
  );
}

function TabBar() {
  const bottom = atBottom();
  const over = covered.value;
  const settings = settingsFront.value;
  const shown = terminalShown.value;
  return (
    <header class="flex h-8.75 shrink-0 bg-tabs text-ui">
      <div role="tablist" class={`${TAB_LIST_CLASS} min-w-0`} onWheel={scrollTabs}>
        <TabFrame active={!over && !settings}>
          <button
            type="button"
            role="tab"
            aria-selected={!over && !settings}
            class={`${TAB_CLASS} px-3`}
            onClick={showManage}
          >
            <LineIcon name="chat" class="size-3.5 shrink-0 text-muted" />
            <span>{text().tabManage}</span>
          </button>
        </TabFrame>
        {!bottom &&
          tabs.value.map((tab) => (
            <TerminalTabItem key={tab.view.key} tab={tab} active={over && activeTab.value === tab} />
          ))}
        {settingsOpen.value && <SettingsTab active={!over && settings} />}
      </div>
      <span class="flex shrink-0 grow items-center justify-end gap-0.5 border-b border-line-soft px-1.5">
        {bottom && tabs.value.length > 0 && (
          <IconButton
            title={keyLabel(`${window.l10n.terminalToggle} (Ctrl+\`)`)}
            pressed={shown}
            onClick={() => (shown ? hideTerminal() : showTerminal())}
          >
            <LineIcon name="terminal" />
          </IconButton>
        )}
        {canOpenTerminal() && (
          <IconButton title={keyLabel(`${window.l10n.settings} (Ctrl+,)`)} onClick={openSettings}>
            <LineIcon name="settings" />
          </IconButton>
        )}
      </span>
    </header>
  );
}

function ErrorBar() {
  const error = hostError.value;
  return error === null ? null : (
    <div role="alert" class="flex shrink-0 items-center gap-4 border-b border-line px-4 py-2">
      <span class="min-w-0 flex-1 wrap-anywhere text-git-deleted">{error}</span>
      <Button onClick={() => void reload()}>{window.l10n.refresh}</Button>
    </div>
  );
}

function Manage() {
  const t = text();
  const row = focused.value;
  const trash = view.value === TRASH;
  const sidebar = preferences.claudeSidebarWidth.value;
  const detail = preferences.claudeDetailWidth.value;

  return (
    <div class="flex h-full min-h-0">
      <div class="relative shrink-0 border-r border-line" style={`width: ${sidebar}px`}>
        <Sidebar />
        <Splitter
          axis="x"
          edge="right"
          onMove={(x) => (preferences.claudeSidebarWidth.value = clamp(x, SIDEBAR_MIN, SIDEBAR_MAX))}
          onEnd={() => savePreferences({ claudeSidebarWidth: preferences.claudeSidebarWidth.value })}
        />
      </div>
      {trash ? (
        <div class="min-w-0 flex-1">
          <TrashView />
        </div>
      ) : (
        <>
          <div class="min-w-0 flex-1">
            <SessionList />
          </div>
          <div
            class="relative shrink-0 border-l border-line"
            style={`width: ${(detail * 100).toFixed(2)}%`}
          >
            <Splitter
              axis="x"
              edge="left"
              onMove={(x) =>
                (preferences.claudeDetailWidth.value = clamp(
                  (window.innerWidth - x) / window.innerWidth,
                  DETAIL_MIN,
                  DETAIL_MAX
                ))
              }
              onEnd={() => savePreferences({ claudeDetailWidth: preferences.claudeDetailWidth.value })}
            />
            {row === null ? (
              <p class="px-4 py-8 text-center text-muted">{t.detailEmpty}</p>
            ) : (
              <SessionDetail key={row.id} row={row} />
            )}
          </div>
        </>
      )}
    </div>
  );
}

const inside = (target: EventTarget | null, selector: string) =>
  target instanceof Element && target.closest(selector) !== null;

function onShortcut(event: KeyboardEvent) {
  if (dialog.value !== null) {
    return;
  }
  const inTerminal = inside(event.target, "[data-terminal]");
  const settings = settingsFront.value && !covered.value && !inTerminal;
  const manage = !settingsFront.value && !covered.value && !inTerminal;
  if (hasCtrl(event) && !event.shiftKey && !event.altKey) {
    if (event.code === "Backquote") {
      event.preventDefault();
      toggleTerminal();
    } else if (event.code === "Comma") {
      event.preventDefault();
      event.stopPropagation();
      openSettings();
    } else if (event.code === "KeyW" && settings) {
      event.preventDefault();
      closeSettings();
    } else if (event.code === "KeyR" && !inTerminal) {
      event.preventDefault();
      void reload();
    } else if (event.code === "KeyF" && manage) {
      event.preventDefault();
      window.dispatchEvent(new Event("claude-find"));
    } else if (event.code === "KeyF" && settings) {
      event.preventDefault();
      document.querySelector<HTMLElement>("[data-settings] input")?.focus();
    } else if (/^Digit[1-9]$/.test(event.code)) {
      const at = Number(event.code.slice(5)) - 1;
      const tab = at === 0 ? null : tabs.value[at - 1];
      if (tab !== undefined) {
        event.preventDefault();
        event.stopPropagation();
        if (tab === null) {
          showManage();
        } else {
          selectTab(tab);
        }
      }
    }
    return;
  }
  if (event.key === "Escape" && manage && contextMenu.value === null && checkedIds.value.size > 0) {
    checkedIds.value = new Set();
  }
}

export function App() {
  useEffect(() => {
    document.addEventListener("keydown", onShortcut, true);
    return () => document.removeEventListener("keydown", onShortcut, true);
  }, []);

  const over = covered.value;
  const settings = settingsFront.value;
  const reading = progress.value;

  if (index.value === null) {
    return (
      <main class="grid h-screen place-items-center px-6 text-center">
        {hostError.value === null ? (
          <div>
            <Loading variant="page" />
            {reading !== null && reading.total > 0 && (
              <p class="mt-4 text-muted tabular-nums">
                {fill(text().reading, reading.done, reading.total)}
              </p>
            )}
          </div>
        ) : (
          <ErrorBar />
        )}
      </main>
    );
  }

  return (
    <div class="flex h-screen flex-col text-ui">
      <TabBar />
      <ErrorBar />
      <div class={over ? "hidden" : "relative min-h-0 flex-1"} inert={over}>
        <div class="isolate h-full" inert={settings}>
          <Manage />
        </div>
        {settings && <SettingsEditor groups={settingGroups} />}
      </div>
      <TerminalPanel />
      <ContextMenu />
      <Dialog />
    </div>
  );
}
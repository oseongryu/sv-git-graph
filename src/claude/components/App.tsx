import { useEffect, useLayoutEffect, useRef } from "preact/hooks";

import { Button } from "@/webview/components/ui/Button";
import { ContextMenu } from "@/webview/components/ui/ContextMenu";
import { Dialog } from "@/webview/components/ui/Dialog";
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
import { openFormDialog } from "@/webview/lib/overlay";
import { preferences, savePreferences } from "@/webview/lib/preferences";
import { contextMenu, dialog, hostError } from "@/webview/lib/stores";
import { hasCtrl } from "@/webview/utils/keys";

import { fill } from "../format";
import { checkedIds, focused, index, progress, reload, TRASH, view } from "../store";
import { text } from "../strings";
import type { TerminalTab } from "../terminals";
import { activeTab, closeTab, selectTab, tabs } from "../terminals";
import { SessionDetail } from "./SessionDetail";
import { SessionList } from "./SessionList";
import { Sidebar } from "./Sidebar";
import { TrashView } from "./TrashView";

const SIDEBAR_MIN = 180;
const SIDEBAR_MAX = 420;
const DETAIL_MIN = 0.25;
const DETAIL_MAX = 0.7;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

function askClose(tab: TerminalTab) {
  const t = text();
  openFormDialog({
    message: t.confirmClose,
    inputs: [],
    action: t.close,
    source: null,
    onSubmit: () => closeTab(tab)
  });
}

function TabItem({ tab }: { tab: TerminalTab }) {
  const active = activeTab.value === tab;
  return (
    <TabFrame active={active}>
      <button
        type="button"
        role="tab"
        aria-selected={active}
        title={`${tab.label}\n${tab.view.title.value}`}
        class={`${TAB_CLASS} max-w-64 pr-1 pl-3`}
        onClick={() => selectTab(tab)}
        onMouseDown={(event) => event.button === 1 && event.preventDefault()}
        onAuxClick={(event) => event.button === 1 && askClose(tab)}
      >
        <LineIcon name="terminal" class="size-3.5 shrink-0 text-muted" />
        <span class="truncate">{tab.label}</span>
      </button>
      <TabCloseButton active={active} label={text().tabClose} onClick={() => askClose(tab)} />
    </TabFrame>
  );
}

function TabBar() {
  const manage = activeTab.value === null;
  return (
    <header class="flex h-8.75 shrink-0 bg-tabs text-ui">
      <div role="tablist" class={`${TAB_LIST_CLASS} min-w-0`} onWheel={scrollTabs}>
        <TabFrame active={manage}>
          <button
            type="button"
            role="tab"
            aria-selected={manage}
            class={`${TAB_CLASS} px-3`}
            onClick={() => selectTab(null)}
          >
            <LineIcon name="chat" class="size-3.5 shrink-0 text-muted" />
            <span>{text().tabManage}</span>
          </button>
        </TabFrame>
        {tabs.value.map((tab) => (
          <TabItem key={tab.view.key} tab={tab} />
        ))}
      </div>
      <span class="grow border-b border-line-soft" />
    </header>
  );
}

function Screen({ tab }: { tab: TerminalTab }) {
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => tab.view.fit());
    tab.view.mount(box.current!);
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  return <div ref={box} class={activeTab.value === tab ? "h-full" : "hidden"} />;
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

function onShortcut(event: KeyboardEvent) {
  if (dialog.value !== null) {
    return;
  }
  const manage = activeTab.value === null;
  if (hasCtrl(event) && !event.shiftKey && !event.altKey) {
    if (event.code === "KeyR" && manage) {
      event.preventDefault();
      void reload();
    } else if (event.code === "KeyF" && manage) {
      event.preventDefault();
      window.dispatchEvent(new Event("claude-find"));
    } else if (/^Digit[1-9]$/.test(event.code)) {
      const at = Number(event.code.slice(5)) - 1;
      const tab = at === 0 ? null : tabs.value[at - 1];
      if (tab !== undefined) {
        event.preventDefault();
        event.stopPropagation();
        selectTab(tab);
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

  const manage = activeTab.value === null;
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
      <div class={manage ? "min-h-0 flex-1" : "hidden"} inert={!manage}>
        <Manage />
      </div>
      <div class={manage ? "hidden" : "min-h-0 flex-1 overflow-hidden bg-tabs pt-1.5 pl-3"}>
        {tabs.value.map((tab) => (
          <Screen key={tab.view.key} tab={tab} />
        ))}
      </div>
      <ContextMenu />
      <Dialog />
    </div>
  );
}
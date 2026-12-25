import { useLayoutEffect, useRef } from "preact/hooks";

import { IconButton } from "@/webview/components/ui/IconButton";
import { LineIcon } from "@/webview/components/ui/LineIcon";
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
import { keyLabel } from "@/webview/utils/keys";

import { text } from "../strings";
import type { TerminalTab } from "../terminals";
import {
  activeTab,
  atBottom,
  closeTab,
  hideTerminal,
  selectTab,
  tabs,
  terminalFull,
  terminalShown,
  toggleFull
} from "../terminals";

const MIN_RATIO = 0.15;
const MAX_RATIO = 0.85;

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

export function TerminalTabItem({ tab, active }: { tab: TerminalTab; active: boolean }) {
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

function Screen({ tab, active }: { tab: TerminalTab; active: boolean }) {
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => tab.view.fit());
    tab.view.mount(box.current!);
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  return <div ref={box} class={active ? "h-full" : "hidden"} />;
}

function resizeTo(y: number) {
  const ratio = (window.innerHeight - y) / window.innerHeight;
  preferences.claudeTerminalHeight.value = Math.min(Math.max(ratio, MIN_RATIO), MAX_RATIO);
}

/** 터미널이 뜨는 곳. 자리를 바꿔도 셸 화면을 다시 붙이지 않도록 탭 자리와 아래 자리가 한 틀을 쓴다 */
export function TerminalPanel() {
  const bottom = atBottom();
  const active = activeTab.value;
  const full = terminalFull.value;
  const docked = bottom && !full;
  const frame = docked
    ? "relative flex shrink-0 flex-col border-t border-line bg-tabs"
    : "relative flex min-h-0 flex-1 flex-col bg-tabs";

  return (
    <section
      data-terminal
      aria-label={window.l10n.terminal}
      class={terminalShown.value ? frame : "hidden"}
      style={docked ? `height: ${(preferences.claudeTerminalHeight.value * 100).toFixed(2)}vh` : ""}
    >
      {docked && (
        <Splitter
          axis="y"
          edge="top"
          onMove={resizeTo}
          onEnd={() => savePreferences({ claudeTerminalHeight: preferences.claudeTerminalHeight.value })}
        />
      )}
      {bottom && (
        <header class="flex h-8.75 shrink-0">
          <div role="tablist" class={`${TAB_LIST_CLASS} min-w-0`} onWheel={scrollTabs}>
            {tabs.value.map((tab) => (
              <TerminalTabItem key={tab.view.key} tab={tab} active={tab === active} />
            ))}
          </div>
          <span class="flex shrink-0 grow items-center justify-end gap-0.5 border-b border-line-soft px-1.5">
            <IconButton
              title={full ? window.l10n.terminalRestore : window.l10n.terminalMaximize}
              onClick={toggleFull}
            >
              <LineIcon name={full ? "down" : "up"} />
            </IconButton>
            <IconButton
              title={keyLabel(`${window.l10n.terminalHide} (Ctrl+\`)`)}
              onClick={hideTerminal}
            >
              <LineIcon name="close" />
            </IconButton>
          </span>
        </header>
      )}
      <div class="min-h-0 flex-1 overflow-hidden pt-1.5 pl-3">
        {tabs.value.map((tab) => (
          <Screen key={tab.view.key} tab={tab} active={tab === active} />
        ))}
      </div>
    </section>
  );
}
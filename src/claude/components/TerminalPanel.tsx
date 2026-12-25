import { TerminalFrame } from "@/webview/components/terminal/TerminalFrame";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { TAB_CLASS, TabCloseButton, TabFrame } from "@/webview/components/ui/Tab";
import { openFormDialog } from "@/webview/lib/overlay";
import { preferences, savePreferences } from "@/webview/lib/preferences";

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
        class={`${TAB_CLASS} max-w-72 pr-1 pl-3`}
        onClick={() => selectTab(tab)}
        onMouseDown={(event) => event.button === 1 && event.preventDefault()}
        onAuxClick={(event) => event.button === 1 && askClose(tab)}
      >
        <LineIcon name="terminal" />
        <span class="truncate">{tab.label}</span>
      </button>
      <TabCloseButton active={active} label={text().tabClose} onClick={() => askClose(tab)} />
    </TabFrame>
  );
}

export function TerminalPanel() {
  const active = activeTab.value;

  return (
    <TerminalFrame
      shown={terminalShown.value}
      place={atBottom() ? "bottom" : "tab"}
      full={terminalFull.value}
      ratio={preferences.claudeTerminalHeight.value}
      onResize={(ratio) => (preferences.claudeTerminalHeight.value = ratio)}
      onResizeEnd={() =>
        savePreferences({ claudeTerminalHeight: preferences.claudeTerminalHeight.value })
      }
      onToggleFull={toggleFull}
      onHide={hideTerminal}
      views={tabs.value.map((tab) => tab.view)}
      active={active?.view ?? null}
      tabs={tabs.value.map((tab) => (
        <TerminalTabItem key={tab.view.key} tab={tab} active={tab === active} />
      ))}
    />
  );
}
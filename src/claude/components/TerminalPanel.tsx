import { ShellTab, TerminalFrame } from "@/webview/components/terminal/TerminalFrame";
import { openFormDialog } from "@/webview/lib/overlay";
import { preferences, savePreferences } from "@/webview/lib/preferences";

import { rows } from "../store";
import { text } from "../strings";
import type { TerminalTab } from "../terminals";
import {
  activeTab,
  atBottom,
  closeTab,
  folderName,
  hideTerminal,
  newTerminal,
  selectTab,
  tabs,
  terminalFull,
  terminalShown,
  toggleFull
} from "../terminals";
import { SessionPicker } from "./Pickers";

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

/** Claude 가 도는 탭은 세션의 지금 이름을 달고 닫기 전에 묻는다. 그냥 셸은 그래프 창처럼 바로 끝낸다 */
export function TerminalTabItem({ tab, active }: { tab: TerminalTab; active: boolean }) {
  if (tab.plain) {
    const folder = folderName(tab.project);
    return (
      <ShellTab
        active={active}
        name={tab.view.name}
        note={folder}
        title={`${folder}\n${tab.view.title.value}`}
        closeLabel={window.l10n.terminalClose}
        onSelect={() => selectTab(tab)}
        onClose={() => closeTab(tab)}
      />
    );
  }
  const titled = rows.value.find((row) => row.id === tab.session)?.label ?? "";
  const name = titled === "" ? tab.label : titled;
  return (
    <ShellTab
      active={active}
      icon="terminal"
      name={name}
      title={`${name}\n${tab.view.title.value}`}
      closeLabel={text().tabClose}
      onSelect={() => selectTab(tab)}
      onClose={() => askClose(tab)}
    />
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
      onNew={(shell) => void newTerminal(shell)}
      views={tabs.value.map((tab) => tab.view)}
      active={active?.view ?? null}
      tabs={tabs.value.map((tab) => (
        <TerminalTabItem key={tab.view.key} tab={tab} active={tab === active} />
      ))}
      tools={<SessionPicker />}
    />
  );
}
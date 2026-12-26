import { baseName } from "@/webview/components/preview/labels";
import { ShellTab, TerminalFrame } from "@/webview/components/terminal/TerminalFrame";
import { preferences, savePreferences } from "@/webview/lib/preferences";
import {
  activeTerminal,
  closeTerminal,
  hideTerminal,
  newTerminal,
  selectTerminal,
  terminalFull,
  terminals,
  terminalShown,
  toggleFull
} from "@/webview/lib/terminals";

export function TerminalPanel() {
  const active = activeTerminal.value;

  return (
    <TerminalFrame
      shown={terminalShown.value}
      place="bottom"
      full={terminalFull.value}
      ratio={preferences.terminalHeight.value}
      onResize={(ratio) => (preferences.terminalHeight.value = ratio)}
      onResizeEnd={() => savePreferences({ terminalHeight: preferences.terminalHeight.value })}
      onToggleFull={toggleFull}
      onHide={() => hideTerminal()}
      onNew={(shell) => void newTerminal(shell)}
      views={terminals.value}
      active={active}
      tabs={terminals.value.map((view) => (
        <ShellTab
          key={view.key}
          active={view === active}
          name={view.name}
          note={baseName(view.repo)}
          title={`${view.repo}\n${view.title.value}`}
          closeLabel={window.l10n.terminalClose}
          onSelect={() => selectTerminal(view)}
          onClose={() => closeTerminal(view)}
        />
      ))}
    />
  );
}
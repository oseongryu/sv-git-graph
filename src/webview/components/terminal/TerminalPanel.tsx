import { baseName } from "@/webview/components/preview/labels";
import { TerminalFrame } from "@/webview/components/terminal/TerminalFrame";
import { IconButton } from "@/webview/components/ui/IconButton";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { TAB_CLASS, TabCloseButton, TabFrame } from "@/webview/components/ui/Tab";
import { openMenuBelow } from "@/webview/lib/actions";
import { preferences, savePreferences } from "@/webview/lib/preferences";
import type { TerminalView } from "@/webview/lib/terminal-view";
import {
  activeTerminal,
  closeTerminal,
  hideTerminal,
  newTerminal,
  selectTerminal,
  shells,
  terminalFull,
  terminals,
  terminalShown,
  toggleFull
} from "@/webview/lib/terminals";
import { keyLabel } from "@/webview/utils/keys";

function TerminalTab({ view, active }: { view: TerminalView; active: boolean }) {
  return (
    <TabFrame active={active}>
      <button
        type="button"
        role="tab"
        aria-selected={active}
        title={`${view.repo}\n${view.title.value}`}
        class={`${TAB_CLASS} max-w-72 pr-1 pl-3`}
        onClick={() => selectTerminal(view)}
        onMouseDown={(event) => event.button === 1 && event.preventDefault()}
        onAuxClick={(event) => event.button === 1 && closeTerminal(view)}
      >
        <span class="truncate">{view.name}</span>
        <span class="truncate text-xs text-muted">{baseName(view.repo)}</span>
      </button>
      <TabCloseButton
        active={active}
        label={window.l10n.terminalClose}
        onClick={() => closeTerminal(view)}
      />
    </TabFrame>
  );
}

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
      views={terminals.value}
      active={active}
      tabs={terminals.value.map((view) => (
        <TerminalTab key={view.key} view={view} active={view === active} />
      ))}
      tools={
        <>
          <IconButton
            title={keyLabel(`${window.l10n.terminalNew} (Ctrl+Shift+\`)`)}
            onClick={() => void newTerminal()}
          >
            <LineIcon name="add" />
          </IconButton>
          {shells().length > 1 && (
            <IconButton
              title={window.l10n.terminalPick}
              onClick={(event) =>
                openMenuBelow(
                  event,
                  "terminal-shell",
                  shells().map(({ id, name }) => ({
                    title: name,
                    onClick: () => void newTerminal(id)
                  }))
                )
              }
            >
              <LineIcon name="down" class="size-3" />
            </IconButton>
          )}
        </>
      }
    />
  );
}
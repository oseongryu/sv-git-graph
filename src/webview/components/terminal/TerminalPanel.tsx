import { useLayoutEffect, useRef } from "preact/hooks";

import { baseName } from "@/webview/components/preview/labels";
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

const MIN_RATIO = 0.1;
const MAX_RATIO = 0.85;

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

function Screen({ view, active }: { view: TerminalView; active: boolean }) {
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => view.fit());
    view.mount(box.current!);
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  return <div ref={box} data-screen class={active ? "h-full" : "hidden"} />;
}

function resizeTo(y: number) {
  const ratio = (window.innerHeight - y) / window.innerHeight;
  preferences.terminalHeight.value = Math.min(Math.max(ratio, MIN_RATIO), MAX_RATIO);
}

export function TerminalPanel() {
  const active = activeTerminal.value;
  const full = terminalFull.value;
  // 파일 탭이 생겨도 높이가 그대로여야 한다. 크기가 바뀌면 Git Bash 가 다음 글자를 놓치곤 한다.
  const height = full ? "100%" : `${(preferences.terminalHeight.value * 100).toFixed(2)}vh`;

  return (
    <section
      data-terminal
      aria-label={window.l10n.terminal}
      class={
        terminalShown.value
          ? "relative flex min-h-0 shrink-0 flex-col border-t border-line bg-tabs text-ui"
          : "hidden"
      }
      style={`height: ${height}`}
    >
      {!full && (
        <Splitter
          axis="y"
          edge="top"
          onMove={resizeTo}
          onEnd={() => savePreferences({ terminalHeight: preferences.terminalHeight.value })}
        />
      )}
      <header class="flex h-8.75 shrink-0">
        <div role="tablist" class={`${TAB_LIST_CLASS} min-w-0`} onWheel={scrollTabs}>
          {terminals.value.map((view) => (
            <TerminalTab key={view.key} view={view} active={view === active} />
          ))}
        </div>
        <span class="flex min-w-24 grow items-center gap-0.5 border-b border-line-soft px-1.5">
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
          <span class="grow" />
          <IconButton
            title={full ? window.l10n.terminalRestore : window.l10n.terminalMaximize}
            onClick={toggleFull}
          >
            <LineIcon name={full ? "down" : "up"} />
          </IconButton>
          <IconButton title={keyLabel(`${window.l10n.terminalHide} (Ctrl+\`)`)} onClick={() => hideTerminal()}>
            <LineIcon name="close" />
          </IconButton>
        </span>
      </header>
      <div class="min-h-0 flex-1 overflow-hidden pt-1.5 pl-3">
        {terminals.value.map((view) => (
          <Screen key={view.key} view={view} active={view === active} />
        ))}
      </div>
    </section>
  );
}
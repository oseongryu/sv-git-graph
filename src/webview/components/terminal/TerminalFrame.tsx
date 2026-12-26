import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";

import { IconButton } from "@/webview/components/ui/IconButton";
import type { LineIconName } from "@/webview/components/ui/LineIcon";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { Splitter } from "@/webview/components/ui/Splitter";
import {
  scrollTabs,
  TAB_CLASS,
  TAB_LIST_CLASS,
  TabCloseButton,
  TabFrame
} from "@/webview/components/ui/Tab";
import { openMenuBelow } from "@/webview/lib/overlay";
import type { TerminalView } from "@/webview/lib/terminal-view";
import { shells } from "@/webview/lib/terminal-view";
import { keyLabel } from "@/webview/utils/keys";

const MIN_RATIO = 0.1;
const MAX_RATIO = 0.85;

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

type ShellTabProps = {
  active: boolean;
  name: string;
  /** 이름 뒤에 흐리게 붙는 말 */
  note?: string;
  icon?: LineIconName;
  title: string;
  closeLabel: string;
  onSelect: () => void;
  onClose: () => void;
};

export function ShellTab({
  active,
  name,
  note,
  icon,
  title,
  closeLabel,
  onSelect,
  onClose
}: ShellTabProps) {
  return (
    <TabFrame active={active}>
      <button
        type="button"
        role="tab"
        aria-selected={active}
        title={title}
        class={`${TAB_CLASS} max-w-72 pr-1 pl-3`}
        onClick={onSelect}
        onMouseDown={(event) => event.button === 1 && event.preventDefault()}
        onAuxClick={(event) => event.button === 1 && onClose()}
      >
        {icon !== undefined && <LineIcon name={icon} />}
        <span class="truncate">{name}</span>
        {note !== undefined && <span class="truncate text-xs text-muted">{note}</span>}
      </button>
      <TabCloseButton active={active} label={closeLabel} onClick={onClose} />
    </TabFrame>
  );
}

/** 새 터미널 단추. 셸이 여럿이면 골라 띄우는 단추가 따라붙는다 */
export function NewTerminalTools({ onNew }: { onNew: (shell?: string) => void }) {
  return (
    <>
      <IconButton
        title={keyLabel(`${window.l10n.terminalNew} (Ctrl+Shift+\`)`)}
        onClick={() => onNew()}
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
              shells().map(({ id, name }) => ({ title: name, onClick: () => onNew(id) }))
            )
          }
        >
          <LineIcon name="down" class="size-3" />
        </IconButton>
      )}
    </>
  );
}

type TerminalFrameProps = {
  shown: boolean;
  /** `bottom` 은 창 아래에 붙어 제 탭 줄을 갖고, `tab` 은 창의 탭 막대 아래를 다 쓴다 */
  place: "bottom" | "tab";
  /** 아래에 붙인 것을 창 가득 키웠다 */
  full: boolean;
  /** 아래에 붙었을 때 창에서 차지하는 비율 */
  ratio: number;
  onResize: (ratio: number) => void;
  onResizeEnd: () => void;
  onToggleFull: () => void;
  onHide: () => void;
  onNew: (shell?: string) => void;
  views: Array<TerminalView>;
  active: TerminalView | null;
  /** 아래에 붙었을 때의 탭들 */
  tabs: ComponentChildren;
  /** 아래에 붙었을 때 크게·숨기기 단추 앞에 더 두는 것 */
  tools?: ComponentChildren;
};

/**
 * 터미널이 뜨는 틀. 셸 화면은 한 번만 붙일 수 있으므로 자리가 바뀌어도 이 틀 하나를 계속 쓴다.
 * 높이는 창을 기준으로 잡는다. 다른 것이 나타나며 크기가 바뀌면 Git Bash 가 다음 글자를 놓치곤 한다.
 */
export function TerminalFrame({
  shown,
  place,
  full,
  ratio,
  onResize,
  onResizeEnd,
  onToggleFull,
  onHide,
  onNew,
  views,
  active,
  tabs,
  tools
}: TerminalFrameProps) {
  const docked = place === "bottom" && !full;

  return (
    <section
      data-terminal
      aria-label={window.l10n.terminal}
      class={
        shown
          ? `relative flex min-h-0 shrink-0 flex-col bg-tabs text-ui ${docked ? "border-t border-line" : ""}`
          : "hidden"
      }
      style={`height: ${docked ? `${(ratio * 100).toFixed(2)}vh` : "100%"}`}
    >
      {docked && (
        <Splitter
          axis="y"
          edge="top"
          onMove={(y) =>
            onResize(
              Math.min(Math.max((window.innerHeight - y) / window.innerHeight, MIN_RATIO), MAX_RATIO)
            )
          }
          onEnd={onResizeEnd}
        />
      )}
      {place === "bottom" && (
        <header class="flex h-8.75 shrink-0">
          <div role="tablist" class={`${TAB_LIST_CLASS} min-w-0`} onWheel={scrollTabs}>
            {tabs}
          </div>
          <span class="flex shrink-0 grow items-center gap-0.5 border-b border-line-soft px-1.5">
            <NewTerminalTools onNew={onNew} />
            <span class="grow" />
            {tools}
            <IconButton
              title={full ? window.l10n.terminalRestore : window.l10n.terminalMaximize}
              onClick={onToggleFull}
            >
              <LineIcon name={full ? "down" : "up"} />
            </IconButton>
            <IconButton title={keyLabel(`${window.l10n.terminalHide} (Ctrl+\`)`)} onClick={onHide}>
              <LineIcon name="close" />
            </IconButton>
          </span>
        </header>
      )}
      <div class="min-h-0 flex-1 overflow-hidden pt-1.5 pl-3">
        {views.map((view) => (
          <Screen key={view.key} view={view} active={view === active} />
        ))}
      </div>
    </section>
  );
}
import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";

import { IconButton } from "@/webview/components/ui/IconButton";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { Splitter } from "@/webview/components/ui/Splitter";
import { scrollTabs, TAB_LIST_CLASS } from "@/webview/components/ui/Tab";
import type { TerminalView } from "@/webview/lib/terminal-view";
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
  views: Array<TerminalView>;
  active: TerminalView | null;
  /** 아래에 붙었을 때의 탭들 */
  tabs: ComponentChildren;
  /** 탭 줄 오른쪽에 더 두는 단추 */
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
          <span class="flex min-w-24 grow items-center gap-0.5 border-b border-line-soft px-1.5">
            {tools}
            <span class="grow" />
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
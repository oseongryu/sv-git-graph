import type { ComponentChildren } from "preact";

import { TOOLBAR_HEIGHT } from "@/webview/constants";

type ToolbarProps = {
  children: ComponentChildren;
  /** 오른쪽 끝에 두는, 창 전체에 닿는 단추들 */
  tools: ComponentChildren;
};

export function Toolbar({ children, tools }: ToolbarProps) {
  return (
    <header
      class="@container/header relative z-10 shrink-0 border-b border-line bg-editor text-ui"
      style={`height: ${TOOLBAR_HEIGHT}px`}
    >
      <div class="flex h-full items-center gap-4 px-3">
        {children}
        <div class="ml-auto flex shrink-0 items-center gap-0.5">{tools}</div>
      </div>
    </header>
  );
}

/** 옆 패널의 머리줄. 도구 막대와 높이가 같다 */
export function PanelHeader({ title, children }: { title: string; children?: ComponentChildren }) {
  return (
    <header
      class="flex shrink-0 items-center gap-0.5 border-b border-line pr-1.5 pl-3"
      style={`height: ${TOOLBAR_HEIGHT}px`}
    >
      <b class="flex-1 truncate">{title}</b>
      {children}
    </header>
  );
}

/** 패널 안에서 줄들을 묶는 제목 */
export function SectionTitle({ children }: { children: ComponentChildren }) {
  return <h3 class="truncate font-semibold">{children}</h3>;
}
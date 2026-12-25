import type { ComponentChildren, RefObject } from "preact";
import { useEffect } from "preact/hooks";

import { TabBar } from "@/webview/components/preview/TabBar";
import { IconButton } from "@/webview/components/ui/IconButton";
import type { LineIconName } from "@/webview/components/ui/LineIcon";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { HeightSplitter, WidthSplitter } from "@/webview/components/preview/splitters";
import { openMenuBelow } from "@/webview/lib/actions";
import { focusInScm } from "@/webview/lib/focus";
import { preferences, savePreferences } from "@/webview/lib/preferences";
import type { PreviewPlace } from "@/types";
import { contextMenu, dialog } from "@/webview/lib/stores";
import { activeTab, closeTab, previewPlace, tabs } from "@/webview/lib/tabs";

const PLACE_ICON: Record<PreviewPlace, LineIconName> = {
  tab: "placeTab",
  right: "placeRight",
  bottom: "placeBottom"
};

function PlaceButton() {
  const chosen = preferences.previewPlace.value;
  const entry = (place: PreviewPlace, title: string) => ({
    title,
    checked: place === chosen,
    onClick: () => savePreferences({ previewPlace: place })
  });

  return (
    <IconButton
      title={window.l10n.previewPlace}
      onClick={(event) =>
        openMenuBelow(event, "preview-place", [
          entry("tab", window.l10n.placeTab),
          entry("right", window.l10n.placeRight),
          entry("bottom", window.l10n.placeBottom)
        ])
      }
    >
      <LineIcon name={PLACE_ICON[previewPlace.value]} />
    </IconButton>
  );
}

/** F7·Shift+F7 로 `selector` 에 맞는 곳 사이를 오간다. */
export function useJump(scroller: RefObject<HTMLElement>, selector: string) {
  const jump = (step: 1 | -1) => {
    const box = scroller.current;
    if (box === null) {
      return;
    }
    const middle = box.getBoundingClientRect().top + box.clientHeight / 2;
    const marks = [...box.querySelectorAll<HTMLElement>(selector)];
    const offset = (mark: HTMLElement) => mark.getBoundingClientRect().top - middle;
    const target =
      step === 1
        ? marks.find((mark) => offset(mark) > 12)
        : marks.findLast((mark) => offset(mark) < -12);
    target?.scrollIntoView({ block: "center" });
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "F7" && dialog.value === null && contextMenu.value === null) {
        event.preventDefault();
        jump(event.shiftKey ? -1 : 1);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return jump;
}

/** 파일 하나를 보이는 창. 설정에 따라 탭으로 그래프 자리를 차지하거나 그 옆이나 아래에 붙는다. */
export function PreviewPane({
  title,
  detail,
  tools,
  scroller,
  children
}: {
  title: ComponentChildren;
  detail: string;
  tools: ComponentChildren;
  scroller: RefObject<HTMLDivElement>;
  children: ComponentChildren;
}) {
  const place = previewPlace.value;
  const key = activeTab.value?.key;
  const joined = place === "bottom" && preferences.detailsPlace.value === "bottom";

  useEffect(() => {
    if (place === "tab" && dialog.value === null && document.hasFocus() && !focusInScm()) {
      scroller.current?.focus({ preventScroll: true });
    }
  }, [place, key]);

  return (
    <section
      data-preview={place}
      aria-label={detail}
      class={`flex min-h-0 min-w-0 flex-col bg-editor text-ui ${
        place === "tab" ? "absolute inset-0" : "relative [grid-area:preview]"
      } ${place === "right" || joined ? "border-l border-line" : ""} ${
        place === "bottom" ? "border-t border-line" : ""
      }`}
    >
      {(place === "right" || joined) && <WidthSplitter />}
      {place === "bottom" && <HeightSplitter />}
      {place !== "tab" && tabs.value.length > 1 && <TabBar graph={false} />}
      <header class="flex h-8 shrink-0 items-center gap-2 border-b border-line-soft pr-1.5 pl-3">
        <span class="flex min-w-0 flex-1 items-baseline gap-2" title={detail}>
          {title}
        </span>
        <span class="flex shrink-0 items-center gap-0.5">
          {tools}
          <PlaceButton />
          {place !== "tab" && key !== undefined && (
            <IconButton title={`${window.l10n.close} (Esc)`} onClick={() => closeTab(key)}>
              <LineIcon name="close" />
            </IconButton>
          )}
        </span>
      </header>
      <div
        ref={scroller}
        data-preview-body
        tabIndex={0}
        class="min-h-0 flex-1 overflow-auto outline-none"
      >
        {children}
      </div>
    </section>
  );
}
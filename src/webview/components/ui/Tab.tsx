import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import { keyLabel } from "@/webview/utils/keys";

import type { LineIconName } from "./LineIcon";
import { LineIcon } from "./LineIcon";

const TAB_LIST_CLASS =
  "flex min-w-0 flex-1 scroll-px-6 overflow-x-auto whitespace-nowrap [scrollbar-width:none]";
/** 한 번 누를 때 탭 줄 폭의 이만큼 옮긴다 */
const SCROLL_STEP = 0.6;

export const TAB_CLASS =
  "flex h-full min-w-0 cursor-pointer items-center gap-1.5 outline-none focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-focus";

export function TabFrame({ active, children }: { active: boolean; children: ComponentChildren }) {
  const frame = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (active) {
      frame.current!.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [active]);

  return (
    <div
      ref={frame}
      class={`group flex shrink-0 items-center border-r border-line-soft ${
        active
          ? "bg-editor shadow-[inset_0_1px_0_var(--color-focus)]"
          : "border-b text-tab-fg hover:bg-editor"
      }`}
    >
      {children}
    </div>
  );
}

export function TabCloseButton({
  active,
  label,
  shortcut = "",
  onClick
}: {
  active: boolean;
  label: string;
  shortcut?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      title={`${label}${shortcut}`}
      aria-label={label}
      class={`mr-1.5 cursor-pointer rounded-sm p-0.5 hover:bg-btn-hover ${
        active ? "" : "opacity-0 group-hover:opacity-100"
      }`}
      onClick={onClick}
    >
      <LineIcon name="close" class="size-3.5" />
    </button>
  );
}

type HomeTabProps = { active: boolean; icon: LineIconName; label: string; onClick: () => void };

/** 탭 막대 맨 앞에 늘 있고 닫지 않는 탭 */
export function HomeTab({ active, icon, label, onClick }: HomeTabProps) {
  return (
    <TabFrame active={active}>
      <button
        type="button"
        role="tab"
        aria-selected={active}
        data-tab=""
        class={`${TAB_CLASS} px-3`}
        onClick={onClick}
      >
        <LineIcon name={icon} />
        {label}
      </button>
    </TabFrame>
  );
}

type SettingsTabProps = { active: boolean; onOpen: () => void; onClose: () => void };

export function SettingsTab({ active, onOpen, onClose }: SettingsTabProps) {
  return (
    <TabFrame active={active}>
      <button
        type="button"
        role="tab"
        aria-selected={active}
        data-tab="settings"
        class={`${TAB_CLASS} pr-1 pl-3`}
        onClick={onOpen}
        onMouseDown={(event) => event.button === 1 && event.preventDefault()}
        onAuxClick={(event) => event.button === 1 && onClose()}
      >
        <LineIcon name="settings" />
        <span>{window.l10n.settings}</span>
      </button>
      <TabCloseButton
        active={active}
        label={window.l10n.tabClose}
        shortcut={keyLabel(" (Ctrl+W)")}
        onClick={onClose}
      />
    </TabFrame>
  );
}

const scrollTabs = (event: WheelEvent & { currentTarget: HTMLElement }) => {
  event.currentTarget.scrollLeft += event.deltaY;
};

function ScrollButton({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  const label = side === "left" ? window.l10n.tabsScrollLeft : window.l10n.tabsScrollRight;
  return (
    <button
      type="button"
      tabIndex={-1}
      title={label}
      aria-label={label}
      data-tabs-scroll={side}
      class={`absolute inset-y-0 z-10 flex w-5 cursor-pointer items-center justify-center border-b border-line-soft bg-tabs text-tab-fg hover:text-fg ${
        side === "left" ? "left-0 border-r" : "right-0 border-l"
      }`}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      <LineIcon name={side} class="size-3.5" />
    </button>
  );
}

/** 탭이 넘치면 가려진 쪽 끝에 옮기는 단추가 나온다. 휠로도 옮긴다 */
export function TabList({ class: extra = "", children }: { class?: string; children: ComponentChildren }) {
  const list = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState({ left: false, right: false });

  useLayoutEffect(() => {
    const element = list.current!;
    const measure = () => {
      const left = element.scrollLeft > 1;
      const right = element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
      setHidden((now) => (now.left === left && now.right === right ? now : { left, right }));
    };
    const resized = new ResizeObserver(measure);
    const changed = new MutationObserver(measure);
    resized.observe(element);
    changed.observe(element, { childList: true, subtree: true, characterData: true });
    element.addEventListener("scroll", measure, { passive: true });
    measure();
    return () => {
      resized.disconnect();
      changed.disconnect();
      element.removeEventListener("scroll", measure);
    };
  }, []);

  const move = (direction: number) =>
    list.current!.scrollBy({
      left: direction * list.current!.clientWidth * SCROLL_STEP,
      behavior: "smooth"
    });

  return (
    <div class={`relative flex min-w-0 ${extra}`}>
      <div ref={list} role="tablist" class={TAB_LIST_CLASS} onWheel={scrollTabs}>
        {children}
      </div>
      {hidden.left && <ScrollButton side="left" onClick={() => move(-1)} />}
      {hidden.right && <ScrollButton side="right" onClick={() => move(1)} />}
    </div>
  );
}
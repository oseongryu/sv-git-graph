import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";

import { keyLabel } from "@/webview/utils/keys";

import type { LineIconName } from "./LineIcon";
import { LineIcon } from "./LineIcon";

export const TAB_LIST_CLASS = "flex overflow-x-auto whitespace-nowrap [scrollbar-width:none]";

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

export const scrollTabs = (event: WheelEvent & { currentTarget: HTMLElement }) => {
  event.currentTarget.scrollLeft += event.deltaY;
};
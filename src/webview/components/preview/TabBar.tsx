import { baseName, rangeLabel, revisionLabel } from "@/webview/components/preview/labels";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import {
  scrollTabs,
  TAB_CLASS,
  TAB_LIST_CLASS,
  TabCloseButton,
  TabFrame
} from "@/webview/components/ui/Tab";
import { openContextMenu } from "@/webview/lib/actions";
import type { Tab } from "@/webview/lib/tabs";
import {
  activate,
  activeTab,
  closeSettings,
  closeTab,
  closeTabs,
  openSettings,
  pinTab,
  previewPlace,
  settingsFront,
  settingsOpen,
  tabs
} from "@/webview/lib/tabs";
import type { ContextMenuEntry } from "@/webview/types";
import { keyLabel } from "@/webview/utils/keys";

function describe(tab: Tab) {
  if (tab.kind === "conflict") {
    const { path } = tab.file;
    return { name: baseName(path), note: window.l10n.tabConflict, title: path };
  }
  if (tab.file === null) {
    return { name: window.l10n.previewNoFile, note: "", title: "" };
  }
  const { newFilePath, to } = tab.file;
  return {
    name: baseName(newFilePath),
    note: revisionLabel(to),
    title: `${newFilePath}\n${rangeLabel(tab.file)}`
  };
}

function tabMenu({ key, pinned }: Tab): Array<ContextMenuEntry> {
  return [
    ...(pinned ? [] : [{ title: window.l10n.tabPin, onClick: () => pinTab(key) }, null]),
    { title: window.l10n.tabClose, onClick: () => closeTab(key) },
    { title: window.l10n.tabCloseOthers, onClick: () => closeTabs((tab) => tab.key !== key) },
    { title: window.l10n.tabCloseAll, onClick: () => closeTabs(() => true) }
  ];
}

function FileTab({ tab, active }: { tab: Tab; active: boolean }) {
  const { name, note, title } = describe(tab);

  return (
    <TabFrame active={active}>
      <button
        type="button"
        role="tab"
        aria-selected={active}
        data-tab={tab.key}
        title={title}
        class={`${TAB_CLASS} max-w-72 pr-1 pl-3 ${tab.pinned ? "" : "italic"}`}
        onClick={() => activate(tab.key)}
        onDblClick={() => pinTab(tab.key)}
        onMouseDown={(event) => event.button === 1 && event.preventDefault()}
        onAuxClick={(event) => event.button === 1 && closeTab(tab.key)}
        onContextMenu={(event) => openContextMenu(event, `tab:${tab.key}`, tabMenu(tab))}
      >
        <span class="truncate">{name}</span>
        <span
          class={`shrink-0 text-xs ${tab.kind === "conflict" ? "text-git-modified" : "text-muted"}`}
        >
          {note}
        </span>
      </button>
      <TabCloseButton
        active={active}
        label={window.l10n.tabClose}
        shortcut={keyLabel(" (Ctrl+W)")}
        onClick={() => closeTab(tab.key)}
      />
    </TabFrame>
  );
}

function SettingsTab({ active }: { active: boolean }) {
  return (
    <TabFrame active={active}>
      <button
        type="button"
        role="tab"
        aria-selected={active}
        data-tab="settings"
        class={`${TAB_CLASS} pr-1 pl-3`}
        onClick={() => openSettings()}
        onMouseDown={(event) => event.button === 1 && event.preventDefault()}
        onAuxClick={(event) => event.button === 1 && closeSettings()}
      >
        <LineIcon name="settings" />
        <span>{window.l10n.settings}</span>
      </button>
      <TabCloseButton
        active={active}
        label={window.l10n.tabClose}
        shortcut={keyLabel(" (Ctrl+W)")}
        onClick={closeSettings}
      />
    </TabFrame>
  );
}

/** 열린 파일들. `graph` 면 그래프로 돌아가는 탭과 설정 탭도 둔다. */
export function TabBar({ graph }: { graph: boolean }) {
  const inFront = graph && settingsFront.value;
  const inTabs = previewPlace.value === "tab";
  const active = inFront || (graph && !inTabs) ? null : activeTab.value;
  const files = graph && !inTabs ? [] : tabs.value;

  return (
    <div
      role="tablist"
      class={`${TAB_LIST_CLASS} h-8.75 shrink-0 bg-tabs text-ui`}
      onWheel={scrollTabs}
    >
      {graph && (
        <TabFrame active={active === null && !inFront}>
          <button
            type="button"
            role="tab"
            aria-selected={active === null && !inFront}
            data-tab=""
            class={`${TAB_CLASS} px-3`}
            onClick={() => activate(null)}
          >
            <LineIcon name="graph" />
            {window.l10n.graph}
          </button>
        </TabFrame>
      )}
      {files.map((tab) => (
        <FileTab key={tab.key} tab={tab} active={tab.key === active?.key} />
      ))}
      {graph && settingsOpen.value && <SettingsTab active={inFront} />}
      <span class="grow border-b border-line-soft" />
    </div>
  );
}
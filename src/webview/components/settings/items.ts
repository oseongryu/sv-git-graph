import { hostInit } from "@/host/local";
import type { Preferences } from "@/types";
import { preferences } from "@/webview/lib/preferences";
import { canUseScm } from "@/webview/lib/scm-panel";
import { canOpenTerminal, shells } from "@/webview/lib/terminals";
import { canChooseTool, CUSTOM, toolChoices } from "@/webview/lib/tools";
import { keyLabel, MAC } from "@/webview/utils/keys";

type KeysOf<T> = {
  [K in keyof Preferences]: Preferences[K] extends T ? K : never;
}[keyof Preferences];

export type ToggleKey = KeysOf<boolean>;
type TextKey = KeysOf<string>;

type Base = { title: string; note?: string };
export type SettingItem = Base &
  (
    | { kind: "choice"; key: TextKey; options: Array<[string, string]> }
    | { kind: "text"; key: TextKey; placeholder: string }
    | { kind: "toggle"; key: ToggleKey }
    | { kind: "toggles"; keys: Array<[ToggleKey, string]> }
    /** 지금 창의 자리를 다시 고정한다 */
    | { kind: "fix" }
  );
export type SettingGroup = { id: string; title: string; items: Array<SettingItem> };

export function keysOf(item: SettingItem): Array<keyof Preferences> {
  switch (item.kind) {
    case "toggles":
      return item.keys.map(([key]) => key);
    case "fix":
      return [];
    default:
      return [item.key];
  }
}

function toolItems(): Array<SettingItem> {
  const l10n = window.l10n;
  if (!canChooseTool()) {
    return [];
  }
  const path = (key: "diffToolPath" | "sourceToolPath", title: string, note: string) => ({
    kind: "text" as const,
    key,
    title,
    note,
    placeholder: MAC ? "/usr/bin/opendiff" : "C:\\Program Files\\WinMerge\\WinMergeU.exe"
  });
  return [
    {
      kind: "choice",
      key: "diffTool",
      title: l10n.diffTool,
      note: l10n.diffToolNote,
      options: [["", l10n.toolBuiltIn], ...toolChoices()]
    },
    ...(preferences.diffTool.value === CUSTOM
      ? [path("diffToolPath", l10n.diffToolPath, l10n.diffToolPathNote)]
      : []),
    {
      kind: "choice",
      key: "sourceTool",
      title: l10n.sourceTool,
      note: l10n.sourceToolNote,
      options: [["", l10n.toolAuto], ...toolChoices()]
    },
    ...(preferences.sourceTool.value === CUSTOM
      ? [path("sourceToolPath", l10n.sourceToolPath, l10n.sourceToolPathNote)]
      : [])
  ];
}

function windowItems(): Array<SettingItem> {
  const l10n = window.l10n;
  const { window: placement, browsers = [] } = hostInit();
  const place = preferences.windowPlace.value;
  const items: Array<SettingItem> = [];

  if (placement !== undefined) {
    items.push({
      kind: "choice",
      key: "windowPlace",
      title: l10n.windowPlace,
      note: l10n.windowPlaceNote,
      options: [
        ["last", l10n.windowLast],
        ["center", l10n.windowCenter],
        ["left", l10n.windowLeft],
        ["right", l10n.windowRight],
        ["max", l10n.windowMax],
        ["fixed", l10n.windowFixed]
      ]
    });
    if (place === "center") {
      items.push({
        kind: "choice",
        key: "windowSize",
        title: l10n.windowSize,
        options: ["50", "60", "70", "80", "90", "100"].map((size) => [size, `${size}%`])
      });
    }
    if (place === "fixed") {
      items.push({ kind: "fix", title: l10n.windowFixAgain });
    }
    if (place !== "last" && place !== "fixed" && placement.monitors.length > 1) {
      items.push({
        kind: "choice",
        key: "windowMonitor",
        title: l10n.windowMonitor,
        options: [
          ["", l10n.monitorActive],
          ...placement.monitors.map(({ id, primary, width, height }): [string, string] => [
            id,
            (primary ? l10n.monitorPrimary : l10n.monitorOther)
              .replace("{0}", id.replace(/\D/g, ""))
              .replace("{1}", `${width}×${height}`)
          ])
        ]
      });
    }
  }
  if (browsers.length > 1) {
    items.push({
      kind: "choice",
      key: "windowBrowser",
      title: l10n.windowBrowser,
      options: browsers.map(({ id, name }) => [id, name])
    });
  }
  return items;
}

/** 지금 쓸 수 있는 설정들. 다른 값에 딸린 설정은 필요할 때만 나온다. */
export function settingGroups(): Array<SettingGroup> {
  const l10n = window.l10n;
  const groups: Array<SettingGroup> = [
    {
      id: "view",
      title: l10n.groupView,
      items: [
        ...toolItems(),
        {
          kind: "choice",
          key: "previewPlace",
          title: l10n.previewPlace,
          note: l10n.previewPlaceNote,
          options: [
            ["tab", l10n.placeTab],
            ["right", l10n.placeRight],
            ["bottom", l10n.placeBottom]
          ]
        },
        {
          kind: "choice",
          key: "diffLayout",
          title: l10n.diffLayout,
          note: l10n.diffLayoutNote,
          options: [
            ["auto", l10n.diffAuto],
            ["split", l10n.diffSideBySide],
            ["inline", l10n.diffInline]
          ]
        },
        { kind: "toggle", key: "diffCollapse", title: l10n.diffCollapse },
        { kind: "toggle", key: "diffIgnoreSpace", title: l10n.diffIgnoreSpace },
        { kind: "toggle", key: "autoPreview", title: l10n.autoPreview, note: l10n.autoPreviewNote }
      ]
    },
    {
      id: "graph",
      title: l10n.groupGraph,
      items: [
        {
          kind: "toggles",
          title: l10n.settingsColumns,
          note: l10n.columnsNote,
          keys: [
            ["showDate", l10n.date],
            ["showAuthor", l10n.author],
            ["showCommit", l10n.commit]
          ]
        },
        {
          kind: "choice",
          key: "dateFormat",
          title: l10n.dateFormat,
          options: [
            ["Date & Time", l10n.dateFull],
            ["Date Only", l10n.dateOnly],
            ["Relative", l10n.dateRelative]
          ]
        },
        {
          kind: "choice",
          key: "detailsPlace",
          title: l10n.detailsPlace,
          options: [
            ["inline", l10n.detailsInline],
            ["bottom", l10n.detailsBottom]
          ]
        },
        {
          kind: "toggle",
          key: "centerDetails",
          title: l10n.centerDetails,
          note: l10n.centerDetailsNote
        }
      ]
    },
    {
      id: "scm",
      title: l10n.groupScm,
      items: [
        ...(canUseScm()
          ? [{ kind: "toggle", key: "scmOpen", title: l10n.scmOpen, note: keyLabel("Ctrl+B") } as const]
          : []),
        { kind: "toggle", key: "fileList", title: l10n.settingsFileList },
        { kind: "toggle", key: "fetchAndPrune", title: l10n.fetchAndPrune }
      ]
    },
    {
      id: "terminal",
      title: l10n.terminal,
      items: canOpenTerminal()
        ? [
            {
              kind: "choice",
              key: "terminalShell",
              title: l10n.terminalShell,
              options: shells().map(({ id, name }) => [id, name])
            },
            { kind: "toggle", key: "terminalCopyOnSelect", title: l10n.terminalCopyOnSelect }
          ]
        : []
    },
    {
      id: "look",
      title: l10n.groupLook,
      items: [
        ...(hostInit().appearance === true
          ? [
              {
                kind: "choice" as const,
                key: "theme" as const,
                title: l10n.theme,
                options: [
                  ["auto", l10n.themeAuto],
                  ["dark", l10n.themeDark],
                  ["light", l10n.themeLight]
                ] as Array<[string, string]>
              },
              {
                kind: "choice" as const,
                key: "locale" as const,
                title: l10n.language,
                options: [
                  ["auto", l10n.languageAuto],
                  ["ko", "한국어"],
                  ["en", "English"]
                ] as Array<[string, string]>
              }
            ]
          : []),
        ...windowItems()
      ]
    }
  ];
  return groups.filter(({ items }) => items.length > 0);
}

export const searchText = (group: SettingGroup, item: SettingItem) =>
  [
    group.title,
    item.title,
    item.note,
    ...(item.kind === "choice" ? item.options.map(([, label]) => label) : []),
    ...(item.kind === "toggles" ? item.keys.map(([, label]) => label) : [])
  ]
    .join(" ")
    .toLowerCase();
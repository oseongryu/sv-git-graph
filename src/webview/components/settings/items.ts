import { preferences } from "@/webview/lib/preferences";
import { canUseScm } from "@/webview/lib/scm-panel";
import { canChooseTool, CUSTOM, toolChoices } from "@/webview/lib/tools";
import { keyLabel, MAC } from "@/webview/utils/keys";

import { lookGroup, terminalGroup } from "./common";
import type { SettingGroup, SettingItem } from "./model";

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
    terminalGroup(),
    lookGroup()
  ];
  return groups.filter(({ items }) => items.length > 0);
}
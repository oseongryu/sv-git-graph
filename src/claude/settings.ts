import { lookGroup, terminalGroup } from "@/webview/components/settings/common";
import type { SettingGroup } from "@/webview/components/settings/model";
import { keyLabel } from "@/webview/utils/keys";

import { KEEP_CHOICES, setKeepDays } from "./actions";
import { fill, formatBytes } from "./format";
import { index, rows } from "./store";
import { text } from "./strings";

function sessionGroup(): SettingGroup {
  const t = text();
  const data = index.value;
  const sessions = rows.value.reduce((sum, row) => sum + row.total, 0);
  const trash = (data?.trash ?? []).reduce((sum, entry) => sum + entry.bytes, 0);
  const current = data?.keepDaysSet ? data.keepDays : null;
  const days = [...new Set([...KEEP_CHOICES, ...(current === null ? [] : [current])])].sort(
    (a, b) => a - b
  );
  return {
    id: "sessions",
    title: t.groupSessions,
    items: [
      {
        kind: "info",
        id: "storage",
        title: t.storage,
        note: fill(t.storageParts, formatBytes(sessions), formatBytes(trash)),
        value: fill(t.totalSize, formatBytes(sessions + trash))
      },
      {
        kind: "pick",
        id: "keepDays",
        title: t.keepTitle,
        note: t.keepDaysMessage,
        value: current === null ? "" : String(current),
        options: [
          ["", t.keepDaysDefault],
          ...days.map((each): [string, string] => [String(each), fill(t.keepDaysOption, each)])
        ],
        onChange: setKeepDays
      },
      { kind: "toggle", key: "claudeSidebarOpen", title: t.sidebarOpen, note: keyLabel("Ctrl+B") }
    ]
  };
}

/** 이 창에서 고르는 설정. 값은 그래프 창과 같은 곳에 저장한다 */
export function settingGroups(): Array<SettingGroup> {
  const l10n = window.l10n;
  const t = text();
  return [
    sessionGroup(),
    terminalGroup([
      {
        kind: "choice",
        key: "claudeTerminalPlace",
        title: t.terminalPlace,
        note: t.terminalPlaceNote,
        options: [
          ["tab", l10n.placeTab],
          ["bottom", l10n.placeBottom]
        ]
      },
      {
        kind: "toggle",
        key: "claudeClassicScreen",
        title: t.classicScreen,
        note: t.classicScreenNote
      }
    ]),
    lookGroup()
  ].filter(({ items }) => items.length > 0);
}
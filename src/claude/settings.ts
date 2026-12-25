import { lookGroup, terminalGroup } from "@/webview/components/settings/common";
import type { SettingGroup } from "@/webview/components/settings/model";

import { text } from "./strings";

/** 이 창에서 고르는 설정. 값은 그래프 창과 같은 곳에 저장한다 */
export function settingGroups(): Array<SettingGroup> {
  const l10n = window.l10n;
  const t = text();
  return [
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
      }
    ]),
    lookGroup()
  ].filter(({ items }) => items.length > 0);
}
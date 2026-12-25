import type { SettingGroup } from "@/webview/components/settings/model";

import { text } from "./strings";
import { canOpenTerminal, shells } from "./terminals";

/** 이 창에서 고르는 설정. 값은 그래프 창과 같은 곳에 저장한다 */
export function settingGroups(): Array<SettingGroup> {
  if (!canOpenTerminal()) {
    return [];
  }
  const l10n = window.l10n;
  const t = text();
  return [
    {
      id: "terminal",
      title: l10n.terminal,
      items: [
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
          kind: "choice",
          key: "terminalShell",
          title: l10n.terminalShell,
          options: shells().map(({ id, name }) => [id, name])
        },
        { kind: "toggle", key: "terminalCopyOnSelect", title: l10n.terminalCopyOnSelect }
      ]
    }
  ];
}
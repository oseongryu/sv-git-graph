import { hostInit } from "@/host/init";
import { FONT_SIZES, preferences, TERMINAL_FONT_SIZES } from "@/webview/lib/preferences";
import { canOpenTerminal, shells } from "@/webview/lib/terminal-view";

import type { SettingGroup, SettingItem } from "./model";

const pixels = (sizes: Array<string>) => sizes.map((size): [string, string] => [size, `${size}px`]);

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

/** 어느 창에서나 고르는 터미널 설정. `first` 는 그 창에만 있는 항목이다 */
export function terminalGroup(first: Array<SettingItem> = []): SettingGroup {
  const l10n = window.l10n;
  return {
    id: "terminal",
    title: l10n.terminal,
    items: canOpenTerminal()
      ? [
          ...first,
          {
            kind: "choice",
            key: "terminalShell",
            title: l10n.terminalShell,
            options: shells().map(({ id, name }) => [id, name])
          },
          {
            kind: "choice",
            key: "terminalFontSize",
            title: l10n.fontSize,
            options: pixels(TERMINAL_FONT_SIZES)
          },
          { kind: "toggle", key: "terminalCopyOnSelect", title: l10n.terminalCopyOnSelect }
        ]
      : []
  };
}

/** 어느 창에서나 고르는 모양과 창 설정 */
export function lookGroup(): SettingGroup {
  const l10n = window.l10n;
  const chosen: Array<SettingItem> =
    hostInit().appearance === true
      ? [
          {
            kind: "choice",
            key: "theme",
            title: l10n.theme,
            options: [
              ["auto", l10n.themeAuto],
              ["dark", l10n.themeDark],
              ["light", l10n.themeLight]
            ]
          },
          {
            kind: "choice",
            key: "locale",
            title: l10n.language,
            options: [
              ["auto", l10n.languageAuto],
              ["ko", "한국어"],
              ["en", "English"]
            ]
          }
        ]
      : [];
  return {
    id: "look",
    title: l10n.groupLook,
    items: [
      ...chosen,
      {
        kind: "choice",
        key: "fontSize",
        title: l10n.fontSize,
        note: l10n.fontSizeNote,
        options: pixels(FONT_SIZES)
      },
      ...windowItems()
    ]
  };
}
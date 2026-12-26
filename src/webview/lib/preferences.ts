import { signal } from "@preact/signals";
import type { Signal } from "@preact/signals";

import { host } from "@/host/transport";
import type { Preferences } from "@/types";
import { hostError } from "@/webview/lib/stores";

export const FONT_SIZES = ["11", "12", "13", "14", "15", "16"];
export const TERMINAL_FONT_SIZES = ["10", "11", "12", "13", "14", "15", "16", "18", "20"];

const DEFAULTS: Preferences = {
  diffTool: "",
  diffToolPath: "",
  sourceTool: "",
  sourceToolPath: "",
  previewPlace: "tab",
  previewWidth: 0.5,
  previewHeight: 0.5,
  autoPreview: false,
  diffLayout: "auto",
  diffCollapse: false,
  diffIgnoreSpace: false,
  detailsPlace: "inline",
  detailsHeight: 250,
  centerDetails: true,
  fileList: false,
  showDate: true,
  showAuthor: true,
  showCommit: true,
  dateFormat: "Date & Time",
  fetchAndPrune: false,
  theme: "auto",
  locale: "auto",
  fontSize: "13",
  scmOpen: true,
  scmWidth: 300,
  terminalHeight: 0.35,
  terminalShell: "",
  terminalCopyOnSelect: true,
  terminalFontSize: "13",
  windowPlace: "last",
  windowMonitor: "",
  windowSize: "80",
  windowBrowser: "",
  claudeSidebarWidth: 240,
  claudeSidebarOpen: true,
  claudeClosedGroups: "",
  claudeDetailWidth: 0.42,
  claudeSort: "recent",
  claudeTerminalPlace: "tab",
  claudeTerminalHeight: 0.5,
  claudeClassicScreen: true
};

const CHOICES: Partial<Record<keyof Preferences, readonly unknown[]>> = {
  previewPlace: ["tab", "right", "bottom"],
  diffLayout: ["auto", "split", "inline"],
  detailsPlace: ["inline", "bottom"],
  dateFormat: ["Date & Time", "Date Only", "Relative"],
  theme: ["auto", "dark", "light"],
  locale: ["auto", "ko", "en"],
  fontSize: FONT_SIZES,
  terminalFontSize: TERMINAL_FONT_SIZES,
  windowPlace: ["last", "center", "left", "right", "max", "fixed"],
  claudeSort: ["recent", "size", "name"],
  claudeTerminalPlace: ["tab", "bottom"]
};

type Store = { [K in keyof Preferences]: Signal<Preferences[K]> };

const KEYS = Object.keys(DEFAULTS) as Array<keyof Preferences>;

export const preferences = Object.fromEntries(
  KEYS.map((key) => [key, signal(DEFAULTS[key])])
) as unknown as Store;

function isValid(key: keyof Preferences, value: unknown) {
  return (
    typeof value === typeof DEFAULTS[key] &&
    (typeof value !== "number" || (Number.isFinite(value) && value > 0)) &&
    (CHOICES[key]?.includes(value) ?? true)
  );
}

function assign(values: Partial<Preferences>) {
  for (const key of KEYS) {
    if (isValid(key, values[key])) {
      (preferences[key] as Signal<unknown>).value = values[key];
    }
  }
}

/** `defaults` 는 호스트의 설정 파일에서 온 기본값 */
export function initPreferences(saved: Partial<Preferences>, defaults: Partial<Preferences>) {
  assign(defaults);
  for (const key of KEYS) {
    Object.assign(DEFAULTS, { [key]: preferences[key].value });
  }
  assign(saved);
}

/** 다른 창이 저장한 값을 받는다. 다시 저장하지 않는다 */
export const receivePreferences = assign;

export const isModified = (key: keyof Preferences) => preferences[key].value !== DEFAULTS[key];

export function resetPreference(key: keyof Preferences) {
  savePreferences({ [key]: DEFAULTS[key] });
}

export function savePreferences(values: Partial<Preferences>) {
  assign(values);
  host.call("savePreferences", values).catch((error: unknown) => {
    hostError.value = error instanceof Error ? error.message : String(error);
  });
}

export function resetPreferences() {
  savePreferences(DEFAULTS);
}
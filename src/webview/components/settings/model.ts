import type { Preferences } from "@/types";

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
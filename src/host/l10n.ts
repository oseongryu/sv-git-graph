import { keyLabel } from "@/webview/utils/keys";

import { en } from "./l10n.en";
import { ko } from "./l10n.ko";

export type LocalizedStrings = Record<keyof typeof en, string>;

const withKeys = (strings: LocalizedStrings) =>
  Object.fromEntries(
    Object.entries(strings).map(([key, text]) => [key, keyLabel(text)])
  ) as LocalizedStrings;

const korean = withKeys(ko);
const english = withKeys(en);

export function l10nFor(locale: string): LocalizedStrings {
  return locale.toLowerCase().startsWith("ko") ? korean : english;
}
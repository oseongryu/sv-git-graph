import { computed, effect, signal } from "@preact/signals";

import { l10nFor } from "@/host/l10n";
import { preferences } from "@/webview/lib/preferences";

const inherited = signal(navigator.language);

/** 설정에서 고른 언어. 같은 언어면 지역까지 담긴 호스트의 값을 쓴다. */
export const locale = computed(() => {
  const chosen = preferences.locale.value;
  return chosen === "auto" || inherited.value.toLowerCase().startsWith(chosen)
    ? inherited.value
    : chosen;
});

const strings = computed(() => l10nFor(locale.value));

Object.defineProperty(window, "l10n", { get: () => strings.value });
effect(() => {
  document.documentElement.lang = locale.value;
});

export function setHostLocale(value: string) {
  inherited.value = value;
}
import { signal } from "@preact/signals";

import { hostInit } from "@/host/local";
import { preferences, savePreferences } from "@/webview/lib/preferences";

const MIN_WIDTH = 200;
const MAX_RATIO = 0.6;

export const windowWidth = signal(window.innerWidth);
window.addEventListener("resize", () => (windowWidth.value = window.innerWidth));

export const canUseScm = () => hostInit().scm === true;
export const scmShown = () => canUseScm() && preferences.scmOpen.value;

export function scmWidth(outer: number) {
  return Math.round(
    Math.max(MIN_WIDTH, Math.min(preferences.scmWidth.value, outer * MAX_RATIO))
  );
}

export function setScmWidth(width: number) {
  preferences.scmWidth.value = Math.max(MIN_WIDTH, width);
  preferences.scmWidth.value = scmWidth(windowWidth.value);
}

export const toggleScm = () => savePreferences({ scmOpen: !preferences.scmOpen.value });
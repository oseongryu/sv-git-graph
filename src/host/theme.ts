import { preferences } from "@/webview/lib/preferences";

import type { HostTheme } from "./contract";

export function applyTheme(theme: HostTheme | undefined) {
  if (theme === "dark" || theme === "light") {
    document.documentElement.dataset.theme = theme;
  } else {
    delete document.documentElement.dataset.theme;
  }
}

function applyFontSize(size: string) {
  document.documentElement.style.setProperty("--text-ui", `${size}px`);
}

/** 설정의 테마와 글씨 크기를 화면에 건다. `initPreferences` 뒤에 한 번 부른다 */
export function watchAppearance() {
  preferences.theme.subscribe(applyTheme);
  preferences.fontSize.subscribe(applyFontSize);
}
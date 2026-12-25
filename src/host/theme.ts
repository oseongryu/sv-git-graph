import type { HostTheme } from "./contract";

export function applyTheme(theme: HostTheme | undefined) {
  if (theme === "dark" || theme === "light") {
    document.documentElement.dataset.theme = theme;
  } else {
    delete document.documentElement.dataset.theme;
  }
}
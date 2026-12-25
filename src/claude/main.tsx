import "./styles.css";

import { render } from "preact";

import { setHostInit } from "@/host/init";
import { applyTheme, watchAppearance } from "@/host/theme";
import { host } from "@/host/transport";
import { setHostLocale } from "@/webview/lib/locale";
import { initPreferences, receivePreferences } from "@/webview/lib/preferences";

import { listen } from "./api";
import { App } from "./components/App";
import { progress, reload } from "./store";
import { restoreTerminals } from "./terminals";

const root = document.getElementById("app")!;

render(<App />, root);

void main().catch((error: unknown) => {
  render(
    <div role="alert" class="p-4">
      {window.l10n.unableToStart.replace(
        "{0}",
        error instanceof Error ? error.message : String(error)
      )}
    </div>,
    root
  );
});

async function main() {
  const init = await host.call("init", null);
  setHostInit(init);
  setHostLocale(init.config?.locale ?? navigator.language);
  initPreferences({ ...init.preferences }, { theme: init.theme ?? "auto" });
  watchAppearance();
  listen((event) => {
    if (event.event === "claude.updated") {
      void reload();
    } else if (event.event === "claude.progress") {
      progress.value = { done: event.done, total: event.total };
    } else if (event.event === "preferences") {
      receivePreferences(event.values);
    } else {
      applyTheme(event.theme);
    }
  });
  await Promise.all([reload(), restoreTerminals()]);
}
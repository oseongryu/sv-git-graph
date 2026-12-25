import { useEffect, useRef } from "preact/hooks";

import type { GitRepo } from "@/types";

import { ConflictBar } from "./components/conflict/ConflictBar";
import { HostErrorBar } from "./components/HostErrorBar";
import { Preview } from "./components/preview/Preview";
import { TabBar } from "./components/preview/TabBar";
import { settingGroups } from "./components/settings/items";
import { SettingsEditor } from "./components/settings/SettingsEditor";
import { ScmPanel } from "./components/scm/ScmPanel";
import { TerminalPanel } from "./components/terminal/TerminalPanel";
import { ContextMenu } from "./components/ui/ContextMenu";
import { Dialog } from "./components/ui/Dialog";
import { MainHeader } from "./layout/MainHeader";
import { Workspace } from "./layout/Workspace";
import { refresh } from "./lib/actions";
import { focusInScm, focusMain } from "./lib/focus";
import { scmShown } from "./lib/scm-panel";
import { onShortcut } from "./lib/shortcuts";
import { dialog } from "./lib/stores";
import {
  graphCovered,
  previewPlace,
  settingsFront,
  settingsOpen,
  settingsTarget,
  tabs
} from "./lib/tabs";
import { restoreTerminals, terminalFull, terminals } from "./lib/terminals";

/** 파일 탭에서 돌아오면 초점을 보던 파일이나 그래프로 되돌린다. */
function useReturnFocus(covered: boolean) {
  const wasCovered = useRef(false);

  useEffect(() => {
    const lost = dialog.value === null && document.hasFocus() && !focusInScm();
    if (wasCovered.current && !covered && lost) {
      focusMain();
    }
    wasCovered.current = covered;
  }, [covered]);
}

export function App({ repos }: { repos: Array<GitRepo> }) {
  useEffect(() => {
    document.addEventListener("keydown", onShortcut);
    void restoreTerminals();
    return () => document.removeEventListener("keydown", onShortcut);
  }, []);

  const covered = graphCovered.value;
  useReturnFocus(covered);

  return (
    <div class="flex h-screen">
      {scmShown() && <ScmPanel />}
      <div class="flex min-w-0 flex-1 flex-col">
        {((previewPlace.value === "tab" && tabs.value.length > 0) || settingsOpen.value) && (
          <TabBar graph />
        )}
        <HostErrorBar onRetry={refresh} />
        <div class="flex min-h-0 flex-1 flex-col">
          <div
            class="relative flex min-h-0 flex-1 flex-col overflow-hidden"
            inert={terminalFull.value}
          >
            <div class="isolate flex min-h-0 flex-1 flex-col" inert={covered}>
              <MainHeader repos={repos} />
              <ConflictBar />
              <Workspace />
            </div>
            {covered &&
              (settingsFront.value ? (
                <SettingsEditor groups={settingGroups} target={settingsTarget} />
              ) : (
                <Preview />
              ))}
          </div>
          {terminals.value.length > 0 && <TerminalPanel />}
        </div>
      </div>
      <ContextMenu />
      <Dialog />
    </div>
  );
}
import type { GitFileChange } from "@/backend/types";
import { hostInit } from "@/host/local";
import { host } from "@/host/transport";
import { openErrorDialog, reopenMenu } from "@/webview/lib/actions";
import { preferences } from "@/webview/lib/preferences";
import { previewFile, selectedRepo } from "@/webview/lib/stores";
import { openDiff, openSettings } from "@/webview/lib/tabs";
import type { ContextMenuEntry } from "@/webview/types";

/** 이 창에서 본다 */
const BUILT_IN = "";
export const CUSTOM = "custom";

export const canChooseTool = () => hostInit().tools !== undefined;

export const toolChoices = (): Array<[string, string]> => [
  ...(hostInit().tools ?? []).map(({ id, name }): [string, string] => [id, name]),
  [CUSTOM, window.l10n.toolCustom]
];

export const canOpenFile = (file: GitFileChange) =>
  hostInit().canOpenFile === true && file.type !== "D";

/** 고른 프로그램이 이 PC 에 없으면 이 창 */
function chosenDiffTool() {
  const chosen = preferences.diffTool.value;
  return canChooseTool() && toolChoices().some(([id]) => id === chosen) ? chosen : BUILT_IN;
}

function report(title: string) {
  return (error: unknown) =>
    openErrorDialog(title, error instanceof Error ? error.message : String(error));
}

function compareIn(tool: string, file: GitFileChange) {
  const repo = selectedRepo.value;
  if (tool === BUILT_IN) {
    openDiff(file);
  } else if (repo !== undefined) {
    previewFile.value = file;
    host.call("openDiff", { repo, file, tool }).catch(report(window.l10n.unableToViewDiff));
  }
}

/** 설정에서 고른 도구로 비교를 연다. */
export const viewDiff = (file: GitFileChange) => compareIn(chosenDiffTool(), file);

/** 파일 목록에서 누른 것. 더블클릭의 두 번째는 넘긴다. */
export function clickFile(event: MouseEvent, file: GitFileChange) {
  if (event.ctrlKey || event.metaKey) {
    openDiff(file, { pinned: true, front: false });
  } else if (event.detail < 2) {
    viewDiff(file);
  }
}

export function pinFile(file: GitFileChange) {
  if (chosenDiffTool() === BUILT_IN) {
    openDiff(file, { pinned: true });
  }
}

export const isShownOutside = (file: GitFileChange) =>
  chosenDiffTool() !== BUILT_IN && previewFile.value === file;

export function openInEditor(path: string, tool = preferences.sourceTool.value) {
  const repo = selectedRepo.value;
  if (repo !== undefined) {
    host.call("openFile", { repo, path, tool }).catch(report(window.l10n.unableToOpenFile));
  }
}

export function otherTools(file: GitFileChange, comparable: boolean): Array<ContextMenuEntry> {
  const label = (text: string, name: string) => text.replace("{0}", name);
  const compare = comparable
    ? [[BUILT_IN, window.l10n.toolBuiltIn], ...toolChoices()].map(([id, name]) => ({
        title: label(window.l10n.compareWith, name!),
        checked: id === chosenDiffTool(),
        onClick: () => compareIn(id!, file)
      }))
    : [];
  const source = canOpenFile(file)
    ? toolChoices().map(([id, name]) => ({
        title: label(window.l10n.openWith, name),
        checked: id === preferences.sourceTool.value,
        onClick: () => openInEditor(file.newFilePath, id)
      }))
    : [];
  return [
    ...compare,
    ...(compare.length > 0 ? [null] : []),
    ...source,
    ...(source.length > 0 ? [null] : []),
    { title: `${window.l10n.toolDefaults}…`, onClick: () => openSettings("diffTool") }
  ];
}

/** 비교와 소스를 여는 메뉴 항목 */
export function openEntries(file: GitFileChange, comparable: boolean): Array<ContextMenuEntry> {
  return [
    ...(comparable
      ? [
          { title: window.l10n.viewDiff, onClick: () => viewDiff(file) },
          { title: window.l10n.openInNewTab, onClick: () => openDiff(file, { pinned: true }) }
        ]
      : []),
    ...(canOpenFile(file)
      ? [{ title: window.l10n.openFile, onClick: () => openInEditor(file.newFilePath) }]
      : []),
    ...(canChooseTool()
      ? [
          {
            title: `${window.l10n.openOther}…`,
            onClick: () => reopenMenu(otherTools(file, comparable))
          }
        ]
      : [])
  ];
}
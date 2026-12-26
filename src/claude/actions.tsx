import { host } from "@/host/transport";
import {
  openContextMenu,
  openErrorDialog,
  openFormDialog,
  openInfoDialog,
  openMenuBelow
} from "@/webview/lib/overlay";
import { preferences, savePreferences } from "@/webview/lib/preferences";
import type { ContextMenuEntry } from "@/webview/types";

import type { TrashEntry, TrashKind } from "./api";
import { call } from "./api";
import { fill, formatBytes } from "./format";
import type { Row } from "./store";
import {
  activeProjects,
  checkedIds,
  focusedId,
  index,
  openHere,
  projectLabel,
  projectPath,
  reload,
  report
} from "./store";
import { text } from "./strings";
import { canOpenTerminal, openInTerminal, selectTab, tabs } from "./terminals";

export const KEEP_CHOICES = [90, 180, 365, 3650];
const MENU_PROJECTS = 12;

/** 끝나면 성공하든 실패하든 목록을 다시 읽는다 */
async function run<T>(task: () => Promise<T>) {
  try {
    return await task();
  } catch (error) {
    report(error);
    return undefined;
  } finally {
    await reload();
  }
}

/** 다른 곳에서도 이 창의 터미널에서도 돌고 있지 않다 */
export const isIdle = (row: Row) => row.running === null && !openHere.value.has(row.id);

/** 방금 기록된 세션은 보이지 않는 곳에서 돌고 있을 수 있어 잠시 옮기지 않는다 */
export const canMove = (row: Row) => isIdle(row) && !row.settling;

const targetsOf = (rows: Array<Row>) => rows.map(({ project, id }) => ({ project, id }));

export const titleOf = (row: Row) =>
  row.label !== "" ? row.label : row.orphan ? text().orphanTitle : text().untitled;

async function moveToTrash(rows: Array<Row>, kind: TrashKind) {
  const result = await run(() => call("trash", { targets: targetsOf(rows), kind }));
  if (result === undefined) {
    return;
  }
  if (kind === "session") {
    const moved = new Set(rows.filter((row) => !result.skipped.includes(row.id)).map((row) => row.id));
    checkedIds.value = new Set([...checkedIds.value].filter((id) => !moved.has(id)));
    if (focusedId.value !== null && moved.has(focusedId.value)) {
      focusedId.value = null;
    }
  }
  if (result.skipped.length > 0) {
    openInfoDialog(fill(text().skipped, result.skipped.length), null);
  }
}

export function trashSessions(rows: Array<Row>) {
  const idle = rows.filter(canMove);
  if (idle.length === 0) {
    if (rows.length > 0) {
      openInfoDialog(fill(text().skipped, rows.length), null);
    }
    return;
  }
  const t = text();
  const size = formatBytes(idle.reduce((sum, row) => sum + row.total, 0));
  const pinned = idle.filter((row) => row.pinned).length;
  openFormDialog({
    message: (
      <>
        {fill(idle.length === 1 ? t.confirmTrashOne : t.confirmTrash, idle.length, size)}
        {pinned > 0 && <strong class="mt-1 block">{fill(t.confirmTrashPinned, pinned)}</strong>}
        <span class="mt-1 block text-muted">{t.confirmTrashNote}</span>
      </>
    ),
    inputs: [],
    action: t.toTrash,
    source: null,
    onSubmit: () => void moveToTrash(idle, "session")
  });
}

export function dropParts(rows: Array<Row>, kind: "subagents" | "toolResults") {
  const t = text();
  const holding = rows.filter((row) => canMove(row) && row[kind].bytes > 0);
  if (holding.length === 0) {
    openInfoDialog(rows.some((row) => row[kind].bytes > 0) ? fill(t.skipped, rows.length) : t.nothingToDo, null);
    return;
  }
  const size = formatBytes(holding.reduce((sum, row) => sum + row[kind].bytes, 0));
  openFormDialog({
    message: fill(kind === "subagents" ? t.confirmDropSubagents : t.confirmDropToolResults, size),
    inputs: [],
    action: t.sizeDrop,
    source: null,
    onSubmit: () => void moveToTrash(holding, kind)
  });
}

export function restoreEntries(entries: Array<TrashEntry>) {
  void run(() => call("restore", { ids: entries.map((entry) => entry.id) }));
}

/** `entries` 가 없으면 휴지통을 비운다 */
export function eraseEntries(entries?: Array<TrashEntry>) {
  const all = index.value?.trash ?? [];
  const chosen = entries ?? all;
  if (chosen.length === 0) {
    return;
  }
  const t = text();
  const size = formatBytes(chosen.reduce((sum, entry) => sum + entry.bytes, 0));
  openFormDialog({
    message: fill(t.confirmErase, chosen.length, size),
    inputs: [],
    action: entries === undefined ? t.eraseAll : t.erase,
    source: null,
    onSubmit: () =>
      void run(() => call("erase", entries === undefined ? {} : { ids: chosen.map((entry) => entry.id) }))
  });
}

export function setPinned(rows: Array<Row>, pinned: boolean) {
  void run(async () => {
    for (const { id } of rows) {
      await call("mark", { id, pinned });
    }
  });
}

export function saveNote(row: Row, note: string) {
  if (note !== row.note) {
    void run(() => call("mark", { id: row.id, note }));
  }
}

export function renameSession(row: Row) {
  const t = text();
  openFormDialog({
    message: t.renameMessage,
    inputs: [{ kind: "text", value: row.label }],
    action: t.rename,
    source: row.id,
    onSubmit: ([title]) => {
      if (title.trim() !== "" && title.trim() !== row.title) {
        void run(() => call("rename", { project: row.project, id: row.id, title }));
      }
    }
  });
}

/** 빈 글자면 Claude Code 의 기본값으로 돌린다 */
export const setKeepDays = (days: string) =>
  void run(() => call("keepDays", { days: days === "" ? null : Number(days) }));

export const resumeCommand = (row: Row) =>
  `${row.cwd === null ? "" : `cd "${row.cwd}"; `}claude --resume ${row.id}`;

export function copyText(value: string) {
  navigator.clipboard.writeText(value).catch(() => host.call("copy", value).catch(report));
}

function resumeOutside(row: Row, fork = false) {
  void run(() => call("external", { project: row.project, session: row.id, fork }));
}

/** 이 창의 터미널에서 잇는다. 터미널을 쓸 수 없으면 바깥 터미널에서 연다 */
export function resume(row: Row, fork = false) {
  if (row.orphan) {
    return;
  }
  const open = tabs.value.find((tab) => tab.session === row.id);
  if (open !== undefined && !fork) {
    selectTab(open);
  } else if (canOpenTerminal()) {
    void openInTerminal(row.project, row.id, titleOf(row), fork).then(() => reload());
  } else {
    resumeOutside(row, fork);
  }
}

export function newSession(project: string, label: string) {
  if (canOpenTerminal()) {
    void openInTerminal(project, null, label);
  } else {
    void run(() => call("external", { project }));
  }
}

async function newSessionIn(folder: string) {
  const found = await call("folder", { path: folder }).catch((error: unknown) => {
    openErrorDialog(error instanceof Error ? error.message : String(error));
    return undefined;
  });
  if (found === undefined) {
    return;
  }
  if (canOpenTerminal()) {
    await openInTerminal(found.project, null, found.label, false, found.path);
  } else {
    await run(() => call("external", { project: found.project, folder: found.path }));
  }
}

function askFolder() {
  const t = text();
  openFormDialog({
    message: t.folderMessage,
    inputs: [{ kind: "text", value: `${index.value?.userHome ?? "~"}/` }],
    action: t.open,
    source: null,
    onSubmit: ([folder]) => void newSessionIn(folder)
  });
}

/** 세션이 있던 폴더 가운데 최근 것들과, 경로를 적어 여는 항목 */
export function newSessionMenu(): Array<ContextMenuEntry> {
  return [
    ...activeProjects.value
      .filter((project) => project.path !== null && project.exists !== false)
      .slice(0, MENU_PROJECTS)
      .map((project) => ({
        title: projectPath(project),
        onClick: () => newSession(project.name, projectLabel(project))
      })),
    null,
    { title: text().otherFolder, onClick: askFolder }
  ];
}

export const canResume = (row: Row) => !row.orphan && isIdle(row);

export function resumeMenu(row: Row): Array<ContextMenuEntry> {
  const t = text();
  return [
    ...(canResume(row)
      ? [
          { title: t.resumeFork, onClick: () => resume(row, true) },
          { title: t.resumeExternal, onClick: () => resumeOutside(row) }
        ]
      : []),
    { title: t.copyCommand, onClick: () => copyText(resumeCommand(row)) },
    { title: t.copyId, onClick: () => copyText(row.id) }
  ];
}

export function rowMenu(row: Row): Array<ContextMenuEntry> {
  const t = text();
  const idle = isIdle(row);
  const here = openHere.value.has(row.id);
  return [
    ...(canResume(row) ? [{ title: t.resume, onClick: () => resume(row) }] : []),
    ...(here ? [{ title: t.showTerminal, onClick: () => resume(row) }] : []),
    ...(row.orphan ? [] : resumeMenu(row)),
    null,
    ...(row.orphan || !idle ? [] : [{ title: t.rename, onClick: () => renameSession(row) }]),
    { title: row.pinned ? t.unpin : t.pin, onClick: () => setPinned([row], !row.pinned) },
    null,
    ...(canMove(row) && row.subagents.bytes > 0
      ? [{ title: t.dropSubagents, onClick: () => dropParts([row], "subagents") }]
      : []),
    ...(canMove(row) ? [{ title: t.toTrash, onClick: () => trashSessions([row]) }] : [])
  ];
}

export function setSort(sort: typeof preferences.claudeSort.value) {
  savePreferences({ claudeSort: sort });
}

/** 앞뒤와 겹친 구분선을 걷어 낸다. 남는 것이 없으면 열지 않는다 */
function tidy(entries: Array<ContextMenuEntry>) {
  const kept = entries.filter((entry, at) => entry !== null || (at > 0 && entries[at - 1] !== null));
  return kept.at(-1) === null ? kept.slice(0, -1) : kept;
}

export function showMenu(event: MouseEvent, source: string, entries: Array<ContextMenuEntry>) {
  const kept = tidy(entries);
  event.preventDefault();
  if (kept.length > 0) {
    openContextMenu(event, source, kept);
  }
}

export function showMenuBelow(
  event: MouseEvent & { currentTarget: HTMLElement },
  source: string,
  entries: Array<ContextMenuEntry>
) {
  const kept = tidy(entries);
  if (kept.length > 0) {
    openMenuBelow(event, source, kept);
  }
}

export function bulkMenu(rows: Array<Row>): Array<ContextMenuEntry> {
  const t = text();
  const allPinned = rows.every((row) => row.pinned);
  return [
    { title: allPinned ? t.unpin : t.pin, onClick: () => setPinned(rows, !allPinned) },
    null,
    ...(rows.some((row) => row.subagents.bytes > 0)
      ? [{ title: t.dropSubagents, onClick: () => dropParts(rows, "subagents") }]
      : []),
    { title: t.toTrash, onClick: () => trashSessions(rows) }
  ];
}
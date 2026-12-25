import type { ComponentChildren } from "preact";
import { useMemo, useState } from "preact/hooks";

import type { ConflictFile, GitFileChange } from "@/backend/types";
import { FILE_COLOUR } from "@/webview/components/commit/FileTree";
import { baseName } from "@/webview/components/preview/labels";
import { IconButton } from "@/webview/components/ui/IconButton";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { openContextMenu } from "@/webview/lib/actions";
import { copyPathEntries } from "@/webview/lib/menus";
import { preferences } from "@/webview/lib/preferences";
import { discard, stage, stageAll, unstage, unstageAll } from "@/webview/lib/scm";
import { activeSource } from "@/webview/lib/stores";
import { activeTab, conflictKey, diffKey, openConflict, openDiff } from "@/webview/lib/tabs";
import {
  canOpenFile,
  clickFile,
  isShownOutside,
  openEntries,
  openInEditor,
  pinFile
} from "@/webview/lib/tools";
import type { ContextMenuEntry } from "@/webview/types";
import type { FileTreeNode } from "@/webview/utils/fileTree";
import { buildFileTree, flattenTree, listFiles } from "@/webview/utils/fileTree";

/** 이보다 많으면 앞의 것만 그린다. 다 그리면 창이 멈춘다. */
const MAX_ROWS = 1000;

const ROW_CLASS = "group/row flex h-5.5 items-center gap-1 pr-2";
const ROW_BUTTON_CLASS =
  "flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left whitespace-nowrap outline-none focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-focus";
const TOOLS_CLASS = "hidden shrink-0 group-focus-within/row:flex group-hover/row:flex";

const indent = (depth: number) => `padding-left: ${8 + depth * 12}px`;

function Tool({ icon, title, onClick }: { icon: "open" | "discard" | "add" | "minus"; title: string; onClick: () => void }) {
  return (
    <IconButton title={title} onClick={onClick}>
      <LineIcon name={icon} class="size-3.5" />
    </IconButton>
  );
}

function StageTools({ files, staged }: { files: Array<GitFileChange>; staged: boolean }) {
  return staged ? (
    <Tool icon="minus" title={window.l10n.unstage} onClick={() => void unstage(files)} />
  ) : (
    <>
      <Tool icon="discard" title={`${window.l10n.discard}…`} onClick={() => discard(files)} />
      <Tool icon="add" title={window.l10n.stage} onClick={() => void stage(files)} />
    </>
  );
}

function scmFileMenu(file: GitFileChange, staged: boolean): Array<ContextMenuEntry> {
  return [
    ...openEntries(file, true),
    null,
    ...(staged
      ? [{ title: window.l10n.unstage, onClick: () => void unstage([file]) }]
      : [
          { title: window.l10n.stage, onClick: () => void stage([file]) },
          { title: `${window.l10n.discard}…`, onClick: () => discard([file]) }
        ]),
    null,
    ...copyPathEntries(file.newFilePath)
  ];
}

const rowColour = (selected: boolean, source: string) =>
  selected
    ? "bg-row-selected shadow-[inset_2px_0_0_var(--color-focus)]"
    : activeSource.value === source
      ? "bg-btn-hover"
      : "hover:bg-btn-hover";

function Name({ path, folder }: { path: string; folder: boolean }) {
  const name = baseName(path);
  return (
    <>
      <span class="max-w-full shrink-0 truncate">{name}</span>
      {folder && (
        <span class="min-w-0 truncate text-xs text-muted">{path.slice(0, -name.length - 1)}</span>
      )}
    </>
  );
}

function FileRow({ file, staged, depth }: { file: GitFileChange; staged: boolean; depth: number }) {
  const key = diffKey(file);
  const source = `scm:${key}`;
  const selected = activeTab.value?.key === key || isShownOutside(file);
  const openBehind = () => openDiff(file, { pinned: true, front: false });
  const letter = file.untracked ? "U" : file.type;

  return (
    <li
      class={`${ROW_CLASS} ${rowColour(selected, source)}`}
      onContextMenu={(event) => openContextMenu(event, source, scmFileMenu(file, staged))}
    >
      <button
        type="button"
        data-scm-row
        data-path={file.newFilePath}
        aria-current={selected ? "true" : undefined}
        title={`${file.type === "R" ? `${file.oldFilePath} → ` : ""}${file.newFilePath}\n${STATUS_TITLE[letter]()}`}
        class={`${ROW_BUTTON_CLASS} ${FILE_COLOUR[file.type]} ${file.type === "D" ? "line-through" : ""}`}
        style={indent(depth)}
        onClick={(event) => clickFile(event, file)}
        onDblClick={() => pinFile(file)}
        onMouseDown={(event) => event.button === 1 && event.preventDefault()}
        onAuxClick={(event) => event.button === 1 && openBehind()}
      >
        <Name path={file.newFilePath} folder={preferences.fileList.value} />
      </button>
      <span class={TOOLS_CLASS}>
        {canOpenFile(file) && (
          <Tool
            icon="open"
            title={window.l10n.openFile}
            onClick={() => openInEditor(file.newFilePath)}
          />
        )}
        <StageTools files={[file]} staged={staged} />
      </span>
      <span class={`w-3 shrink-0 text-center text-xs font-semibold ${FILE_COLOUR[file.type]}`}>
        {letter}
      </span>
    </li>
  );
}

const STATUS_TITLE = {
  A: () => window.l10n.statusAdded,
  M: () => window.l10n.statusModified,
  D: () => window.l10n.statusDeleted,
  R: () => window.l10n.statusRenamed,
  U: () => window.l10n.statusUntracked
};

type TreeProps = {
  nodes: Array<FileTreeNode>;
  staged: boolean;
  closed: ReadonlySet<string>;
  onToggle: (path: string) => void;
  depth?: number;
};

function Rows({ nodes, staged, closed, onToggle, depth = 1 }: TreeProps) {
  return (
    <>
      {nodes.map((node) => {
        if (node.type === "file") {
          return (
            <FileRow key={node.file.newFilePath} file={node.file} staged={staged} depth={depth} />
          );
        }
        const open = !closed.has(node.path);
        return (
          <li key={`${node.path}/`}>
            <div class={`${ROW_CLASS} hover:bg-btn-hover`}>
              <button
                type="button"
                data-scm-row
                aria-expanded={open}
                class={ROW_BUTTON_CLASS}
                style={indent(depth - 1)}
                onClick={() => onToggle(node.path)}
              >
                <LineIcon name={open ? "down" : "right"} class="size-3 shrink-0 text-muted" />
                <span class="truncate">{node.name}</span>
              </button>
              <span class={TOOLS_CLASS}>
                <StageTools files={flattenTree(node.children)} staged={staged} />
              </span>
            </div>
            {open && (
              <ul class="list-none">
                <Rows
                  nodes={node.children}
                  staged={staged}
                  closed={closed}
                  onToggle={onToggle}
                  depth={depth + 1}
                />
              </ul>
            )}
          </li>
        );
      })}
    </>
  );
}

function Section({
  title,
  count,
  tools,
  children
}: {
  title: string;
  count: number;
  tools?: ComponentChildren;
  children: ComponentChildren;
}) {
  const [open, setOpen] = useState(true);
  return (
    <section aria-label={title}>
      <div class={`${ROW_CLASS} sticky top-0 z-1 bg-tabs hover:bg-btn-hover`}>
        <button
          type="button"
          data-scm-row
          aria-expanded={open}
          class={`${ROW_BUTTON_CLASS} pl-1 font-semibold`}
          onClick={() => setOpen(!open)}
        >
          <LineIcon name={open ? "down" : "right"} class="size-3 shrink-0" />
          <span class="truncate">{title}</span>
        </button>
        <span class={TOOLS_CLASS}>{tools}</span>
        <span class="min-w-4.5 shrink-0 rounded-full bg-btn-hover px-1.5 text-center text-xs leading-4.5">
          {count}
        </span>
      </div>
      {open && <ul class="list-none">{children}</ul>}
    </section>
  );
}

export function ChangeSection({ files, staged }: { files: Array<GitFileChange>; staged: boolean }) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set());
  const asList = preferences.fileList.value;
  const rest = files.length - MAX_ROWS;
  const nodes = useMemo(() => {
    const shown = files.slice(0, MAX_ROWS);
    return asList ? listFiles(shown) : buildFileTree(shown);
  }, [files, asList]);

  function toggle(path: string) {
    const next = new Set(closed);
    if (!next.delete(path)) {
      next.add(path);
    }
    setClosed(next);
  }

  return (
    <Section
      title={staged ? window.l10n.stagedChanges : window.l10n.unstagedChanges}
      count={files.length}
      tools={
        staged ? (
          <Tool icon="minus" title={window.l10n.unstageAll} onClick={() => void unstageAll()} />
        ) : (
          <>
            <Tool
              icon="discard"
              title={`${window.l10n.discardAll}…`}
              onClick={() => discard(files)}
            />
            <Tool icon="add" title={window.l10n.stageAll} onClick={() => void stageAll()} />
          </>
        )
      }
    >
      <Rows nodes={nodes} staged={staged} closed={closed} onToggle={toggle} />
      {rest > 0 && (
        <li class="px-3 py-1 text-muted">
          {window.l10n.moreFiles.replace("{0}", rest.toLocaleString())}
        </li>
      )}
    </Section>
  );
}

export function ConflictSection({ files }: { files: Array<ConflictFile> }) {
  return (
    <Section title={window.l10n.mergeChanges} count={files.length}>
      {files.map((file) => {
        const selected = activeTab.value?.key === conflictKey(file.path);
        return (
          <li key={file.path} class={`${ROW_CLASS} ${rowColour(selected, "")}`}>
            <button
              type="button"
              data-scm-row
              data-path={file.path}
              title={file.path}
              disabled={!file.current || !file.incoming}
              class={`${ROW_BUTTON_CLASS} text-git-deleted disabled:cursor-default`}
              style={indent(1)}
              onClick={() => openConflict(file)}
            >
              <Name path={file.path} folder />
            </button>
            <span class="w-3 shrink-0 text-center text-xs font-semibold text-git-deleted">!</span>
          </li>
        );
      })}
    </Section>
  );
}
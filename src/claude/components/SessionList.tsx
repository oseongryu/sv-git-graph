import { useEffect, useRef } from "preact/hooks";

import { Button } from "@/webview/components/ui/Button";
import { IconButton } from "@/webview/components/ui/IconButton";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { contextMenu } from "@/webview/lib/stores";
import { preferences } from "@/webview/lib/preferences";
import { keyLabel } from "@/webview/utils/keys";

import {
  bulkMenu,
  dropParts,
  newSession,
  resume,
  rowMenu,
  setPinned,
  setSort,
  showMenu,
  titleOf,
  trashSessions
} from "../actions";
import { fill, formatAgo, formatBytes, splitPath, tilde } from "../format";
import type { Row } from "../store";
import {
  checked,
  checkedIds,
  focusedId,
  index,
  query,
  reload,
  rows,
  sizeOf,
  view,
  visible
} from "../store";
import { text } from "../strings";
import { Badges } from "./Badge";

const BOX_CLASS =
  "size-4 shrink-0 cursor-pointer appearance-none rounded-sm bg-checkbox outline-1 outline-checkbox-border checked:bg-checkbox-checked checked:outline-checkbox-checked indeterminate:bg-checkbox-checked focus-visible:outline-2 focus-visible:outline-focus";

function Box({
  label,
  checked: on,
  partial = false,
  onToggle
}: {
  label: string;
  checked: boolean;
  partial?: boolean;
  onToggle: (event: MouseEvent) => void;
}) {
  return (
    <span class="relative flex size-4 shrink-0 items-center justify-center">
      <input
        type="checkbox"
        aria-label={label}
        class={BOX_CLASS}
        checked={on}
        indeterminate={partial}
        onClick={(event) => {
          event.stopPropagation();
          onToggle(event);
        }}
      />
      <LineIcon
        name={partial ? "minus" : "check"}
        class={`pointer-events-none absolute size-3.5 text-checkbox-check ${on || partial ? "" : "hidden"}`}
      />
    </span>
  );
}

/** 마지막으로 고른 줄. Shift 로 여기서부터 이어서 고른다 */
let anchor: string | null = null;

function toggle(id: string, range: boolean) {
  const next = new Set(checkedIds.value);
  const list = visible.value.map((row) => row.id);
  const from = anchor === null ? -1 : list.indexOf(anchor);
  const to = list.indexOf(id);
  if (range && from !== -1 && to !== -1) {
    list.slice(Math.min(from, to), Math.max(from, to) + 1).forEach((each) => next.add(each));
  } else if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  anchor = id;
  checkedIds.value = next;
}

function pick(row: Row, event: MouseEvent) {
  if (event.shiftKey || event.ctrlKey || event.metaKey) {
    toggle(row.id, event.shiftKey);
    return;
  }
  anchor = row.id;
  focusedId.value = row.id;
}

function where(row: Row) {
  const home = index.value?.userHome ?? "";
  if (row.cwd === null) {
    return row.project;
  }
  const { name } = splitPath(tilde(row.cwd, home));
  return row.branch === null || row.branch === "HEAD" ? name : `${name} · ${row.branch}`;
}

function Line({ row }: { row: Row }) {
  const t = text();
  const active = focusedId.value === row.id;
  const on = checkedIds.value.has(row.id);
  const menuOpen = contextMenu.value?.source === row.id;
  const last = row.lastPrompt?.trim().split("\n")[0] ?? "";

  return (
    <div
      role="option"
      aria-selected={active}
      data-row={row.id}
      class={`flex cursor-default items-start gap-2.5 border-b border-line-soft px-3 py-2 ${
        active ? "bg-row-selected" : on || menuOpen ? "bg-row-hover" : "hover:bg-row-hover"
      }`}
      onClick={(event) => pick(row, event)}
      onDblClick={() => resume(row)}
      onContextMenu={(event) => {
        const many = checkedIds.value.has(row.id) && checkedIds.value.size > 1;
        showMenu(event, row.id, many ? bulkMenu(checked.value) : rowMenu(row));
      }}
    >
      <span class="pt-0.5">
        <Box label={titleOf(row)} checked={on} onToggle={(event) => toggle(row.id, event.shiftKey)} />
      </span>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-1.5">
          {row.pinned && <LineIcon name="keep" class="size-3.5 shrink-0 text-focus" />}
          <span class={`min-w-0 truncate font-medium ${row.label === "" ? "text-muted" : ""}`}>
            {titleOf(row)}
          </span>
          <Badges row={row} />
        </div>
        {last !== "" && last !== row.label && (
          <p class="mt-0.5 truncate text-xs text-muted">{last}</p>
        )}
        {row.note !== "" && <p class="mt-0.5 truncate text-xs text-git-modified">{row.note}</p>}
        <p class="mt-0.5 flex gap-2 text-xs text-muted">
          <span class="min-w-0 truncate">{where(row)}</span>
          {row.promptCount > 0 && <span class="shrink-0">{fill(t.prompts, row.promptCount)}</span>}
        </p>
      </div>
      <div class="shrink-0 text-right text-xs text-muted tabular-nums">
        <p>{formatAgo(row.endedAt)}</p>
        <p class="mt-0.5">{formatBytes(sizeOf(row))}</p>
      </div>
    </div>
  );
}

function BulkBar() {
  const t = text();
  const chosen = checked.value;
  const allPinned = chosen.every((row) => row.pinned);
  const size = formatBytes(chosen.reduce((sum, row) => sum + row.total, 0));
  return (
    <div class="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-line bg-row-hover px-3 py-1.5">
      <span class="mr-auto">{fill(t.selected, chosen.length, size)}</span>
      <Button onClick={() => setPinned(chosen, !allPinned)}>{allPinned ? t.unpin : t.pin}</Button>
      {chosen.some((row) => row.subagents.bytes > 0) && (
        <Button onClick={() => dropParts(chosen, "subagents")}>{t.dropSubagents}</Button>
      )}
      <Button onClick={() => trashSessions(chosen)}>{t.toTrash}</Button>
      <IconButton title={t.clearSelection} onClick={() => (checkedIds.value = new Set())}>
        <LineIcon name="close" />
      </IconButton>
    </div>
  );
}

function move(step: number) {
  const list = visible.value;
  if (list.length === 0) {
    return;
  }
  const at = list.findIndex((row) => row.id === focusedId.value);
  const next = list[Math.min(Math.max(at + step, 0), list.length - 1)]!;
  focusedId.value = next.id;
  anchor = next.id;
  document.querySelector(`[data-row="${next.id}"]`)?.scrollIntoView({ block: "nearest" });
}

function onKey(event: KeyboardEvent) {
  const row = visible.value.find((each) => each.id === focusedId.value);
  switch (event.key) {
    case "ArrowDown":
      move(1);
      break;
    case "ArrowUp":
      move(-1);
      break;
    case "Enter":
      if (row !== undefined) {
        resume(row);
      }
      break;
    case " ":
      if (row !== undefined) {
        toggle(row.id, false);
      }
      break;
    case "Delete": {
      const chosen = checked.value.length > 0 ? checked.value : row === undefined ? [] : [row];
      trashSessions(chosen);
      break;
    }
    default:
      return;
  }
  event.preventDefault();
}

export function SessionList() {
  const t = text();
  const list = visible.value;
  const search = useRef<HTMLInputElement>(null);
  const picked = list.filter((row) => checkedIds.value.has(row.id)).length;
  const project = view.value.startsWith("project:")
    ? index.value?.projects.find((each) => `project:${each.name}` === view.value)
    : undefined;

  useEffect(() => {
    const focusSearch = () => search.current?.focus();
    window.addEventListener("claude-find", focusSearch);
    return () => window.removeEventListener("claude-find", focusSearch);
  }, []);

  return (
    <section class="flex h-full min-w-0 flex-col">
      <header class="flex h-9 shrink-0 items-center gap-2 border-b border-line px-3">
        <Box
          label={t.selectAll}
          checked={picked > 0 && picked === list.length}
          partial={picked > 0 && picked < list.length}
          onToggle={() =>
            (checkedIds.value = picked === list.length ? new Set() : new Set(list.map((row) => row.id)))
          }
        />
        <label class="flex min-w-0 flex-1 items-center gap-1.5 rounded-sm bg-input px-2 py-0.5 text-input-fg outline-1 outline-line focus-within:outline-focus">
          <LineIcon name="find" class="size-3.5 shrink-0 text-muted" />
          <input
            ref={search}
            type="search"
            class="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
            placeholder={t.search}
            aria-label={t.search}
            value={query.value}
            onInput={(event) => (query.value = event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                query.value = "";
              } else if (event.key === "ArrowDown") {
                event.preventDefault();
                move(1);
              }
            }}
          />
        </label>
        <select
          aria-label={t.sort}
          title={t.sort}
          class="cursor-pointer rounded-sm bg-dropdown px-1 py-0.5 text-dropdown-fg outline-1 outline-dropdown-border focus:outline-focus"
          value={preferences.claudeSort.value}
          onChange={(event) => setSort(event.currentTarget.value as typeof preferences.claudeSort.value)}
        >
          <option value="recent">{t.sortRecent}</option>
          <option value="size">{t.sortSize}</option>
          <option value="name">{t.sortName}</option>
        </select>
        {project !== undefined && project.exists !== false && (
          <IconButton
            title={t.newSession}
            onClick={() => newSession(project.name, splitPath(project.path ?? project.name).name)}
          >
            <LineIcon name="add" />
          </IconButton>
        )}
        <IconButton title={keyLabel(`${window.l10n.refresh} (Ctrl+R)`)} onClick={() => void reload()}>
          <LineIcon name="refresh" />
        </IconButton>
      </header>
      {checked.value.length > 0 && <BulkBar />}
      <div
        role="listbox"
        aria-label={t.tabManage}
        aria-multiselectable="true"
        tabIndex={0}
        data-list
        class="min-h-0 flex-1 overflow-y-auto outline-none"
        onKeyDown={onKey}
      >
        {list.length === 0 ? (
          <p class="px-3 py-8 text-center text-muted">
            {query.value !== "" && rows.value.length > 0 ? t.noMatch : t.listEmpty}
          </p>
        ) : (
          list.map((row) => <Line key={row.id} row={row} />)
        )}
      </div>
    </section>
  );
}
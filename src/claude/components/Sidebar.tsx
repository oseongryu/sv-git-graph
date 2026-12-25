import type { LineIconName } from "@/webview/components/ui/LineIcon";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { PanelHeader, SectionTitle } from "@/webview/components/ui/Toolbar";
import { openContextMenu } from "@/webview/lib/overlay";

import { changeKeepDays, copyText, newSession } from "../actions";
import type { Project } from "../api";
import { fill, formatBytes, splitPath, tilde } from "../format";
import { index, projectView, rows, selectView, SOON_DAYS, tallies, TRASH, view } from "../store";
import { text } from "../strings";

type ItemProps = {
  name: string;
  icon: LineIconName;
  label: string;
  hint?: string;
  count: number;
  bytes?: number;
  /** 작업 폴더가 없어졌다 */
  gone?: boolean;
  onMenu?: (event: MouseEvent) => void;
};

function Item({ name, icon, label, hint, count, bytes, gone = false, onMenu }: ItemProps) {
  const active = view.value === name;
  return (
    <button
      type="button"
      title={hint}
      aria-current={active}
      class={`flex h-5.5 w-full cursor-pointer items-center gap-2 px-3 text-left outline-none focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-focus ${
        active ? "bg-row-selected" : "hover:bg-row-hover"
      } ${count === 0 ? "text-muted" : ""}`}
      onClick={() => selectView(name)}
      onContextMenu={onMenu}
    >
      <LineIcon name={icon} class="size-4 shrink-0 text-muted" />
      <span class={`min-w-0 flex-1 truncate ${gone ? "line-through decoration-muted" : ""}`}>
        {label}
      </span>
      {bytes !== undefined && bytes > 0 && (
        <span class="shrink-0 text-xs text-muted tabular-nums">{formatBytes(bytes)}</span>
      )}
      <span class="w-6 shrink-0 text-right text-xs text-muted tabular-nums">{count}</span>
    </button>
  );
}

function Heading({ children }: { children: string }) {
  return (
    <div class="px-3 pt-3 pb-1">
      <SectionTitle>{children}</SectionTitle>
    </div>
  );
}

function View({ name, icon, label, hint }: Pick<ItemProps, "name" | "icon" | "label" | "hint">) {
  const tally = tallies.value.get(name);
  return (
    <Item
      name={name}
      icon={icon}
      label={label}
      {...(hint !== undefined && { hint })}
      count={tally?.count ?? 0}
      bytes={tally?.bytes ?? 0}
    />
  );
}

function ProjectItem({ project, home }: { project: Project; home: string }) {
  const t = text();
  const name = projectView(project.name);
  const tally = tallies.value.get(name);
  const shown = project.path === null ? project.name : tilde(project.path, home);
  const label = project.path === null ? project.name : splitPath(shown).name;
  const gone = project.exists === false;
  return (
    <Item
      name={name}
      icon="folder"
      label={label}
      hint={gone ? `${shown}\n${t.folderGone}` : shown}
      count={tally?.count ?? 0}
      bytes={tally?.bytes ?? 0}
      gone={gone}
      onMenu={(event) =>
        openContextMenu(event, name, [
          ...(gone ? [] : [{ title: t.newSession, onClick: () => newSession(project.name, label) }]),
          ...(project.path === null
            ? []
            : [{ title: window.l10n.copyRepoPath, onClick: () => copyText(project.path ?? "") }])
        ])
      }
    />
  );
}

export function Sidebar() {
  const t = text();
  const data = index.value!;
  const latest = new Map<string, number>();
  for (const row of rows.value) {
    latest.set(row.project, Math.max(latest.get(row.project) ?? 0, row.endedAt));
  }
  const projects = data.projects
    .filter((project) => latest.has(project.name))
    .sort((a, b) => latest.get(b.name)! - latest.get(a.name)!);
  const total = rows.value.reduce((sum, row) => sum + row.total, 0);
  const trashBytes = data.trash.reduce((sum, entry) => sum + entry.bytes, 0);

  return (
    <nav class="flex h-full flex-col bg-tabs">
      <PanelHeader title={t.tabManage} />
      <div class="min-h-0 flex-1 overflow-y-auto pb-2">
        <Heading>{t.groupViews}</Heading>
        <View name="all" icon="chat" label={t.viewAll} />
        <View name="pinned" icon="keep" label={t.viewPinned} hint={t.hintPinned} />
        <View name="running" icon="play" label={t.viewRunning} />
        <View name="unfinished" icon="clock" label={t.viewUnfinished} hint={t.hintUnfinished} />
        <Heading>{t.groupCleanup}</Heading>
        <View
          name="expiring"
          icon="clock"
          label={t.viewExpiring}
          hint={fill(t.hintExpiring, SOON_DAYS)}
        />
        <View name="cleanup" icon="trash" label={t.viewCleanup} hint={t.hintCleanup} />
        <View name="subagents" icon="stash" label={t.viewSubagents} hint={t.hintSubagents} />
        <Item
          name={TRASH}
          icon="trash"
          label={t.viewTrash}
          hint={t.trashNote}
          count={data.trash.length}
          bytes={trashBytes}
        />
        <Heading>{t.groupProjects}</Heading>
        {projects.map((project) => (
          <ProjectItem key={project.name} project={project} home={data.userHome} />
        ))}
      </div>
      <footer class="shrink-0 border-t border-line-soft px-3 py-2 text-xs text-muted">
        <p class="text-fg">{fill(t.totalSize, formatBytes(total + trashBytes))}</p>
        <p class="mt-1">
          {fill(t.keepDays, data.keepDays)}{" "}
          <button
            type="button"
            class="cursor-pointer text-fg underline underline-offset-2 hover:text-focus"
            onClick={changeKeepDays}
          >
            {t.keepDaysChange}
          </button>
        </p>
      </footer>
    </nav>
  );
}
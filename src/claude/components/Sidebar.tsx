import type { ComponentChildren } from "preact";

import { IconButton } from "@/webview/components/ui/IconButton";
import type { LineIconName } from "@/webview/components/ui/LineIcon";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { Section } from "@/webview/components/ui/Section";
import { PanelHeader } from "@/webview/components/ui/Toolbar";
import { openContextMenu } from "@/webview/lib/overlay";
import { preferences, savePreferences } from "@/webview/lib/preferences";
import { keyLabel } from "@/webview/utils/keys";

import { copyText, newSession } from "../actions";
import type { Project } from "../api";
import { formatBytes } from "../format";
import {
  activeProjects,
  index,
  projectLabel,
  projectPath,
  projectView,
  selectView,
  tallies,
  toggleSidebar,
  TRASH,
  view
} from "../store";
import { text } from "../strings";
import type { ViewItem } from "../views";
import { viewGroups } from "../views";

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
    <li>
      <button
        type="button"
        title={hint}
        aria-current={active}
        class={`flex h-5.5 w-full cursor-pointer items-center gap-2 pr-3 pl-5 text-left outline-none focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-focus ${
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
    </li>
  );
}

function View({ item }: { item: ViewItem }) {
  const trash = index.value!.trash;
  const tally =
    item.name === TRASH
      ? { count: trash.length, bytes: trash.reduce((sum, entry) => sum + entry.bytes, 0) }
      : tallies.value.get(item.name);
  return <Item {...item} count={tally?.count ?? 0} bytes={tally?.bytes ?? 0} />;
}

function ProjectItem({ project }: { project: Project }) {
  const t = text();
  const name = projectView(project.name);
  const tally = tallies.value.get(name);
  const shown = projectPath(project);
  const label = projectLabel(project);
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

const closedGroups = () =>
  new Set(preferences.claudeClosedGroups.value.split(",").filter(Boolean));

function toggleGroup(id: string) {
  const closed = closedGroups();
  if (!closed.delete(id)) {
    closed.add(id);
  }
  savePreferences({ claudeClosedGroups: [...closed].join(",") });
}

function Group({ id, title, children }: { id: string; title: string; children: ComponentChildren }) {
  return (
    <Section title={title} open={!closedGroups().has(id)} onToggle={() => toggleGroup(id)}>
      {children}
    </Section>
  );
}

export function Sidebar() {
  const t = text();
  return (
    <nav class="flex h-full flex-col bg-tabs">
      <PanelHeader title={t.tabManage}>
        <IconButton title={keyLabel(`${t.sidebarHide} (Ctrl+B)`)} onClick={toggleSidebar}>
          <LineIcon name="close" />
        </IconButton>
      </PanelHeader>
      <div class="min-h-0 flex-1 overflow-y-auto py-1">
        {viewGroups().map((group) => (
          <Group key={group.id} id={group.id} title={group.title}>
            {group.views.map((item) => (
              <View key={item.name} item={item} />
            ))}
          </Group>
        ))}
        <Group id="projects" title={t.groupProjects}>
          {activeProjects.value.map((project) => (
            <ProjectItem key={project.name} project={project} />
          ))}
        </Group>
      </div>
    </nav>
  );
}
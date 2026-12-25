import { Button } from "@/webview/components/ui/Button";

import { eraseEntries, restoreEntries } from "../actions";
import type { TrashEntry, TrashKind } from "../api";
import { fill, formatAgo, formatBytes, splitPath, tilde } from "../format";
import { index } from "../store";
import type { Strings } from "../strings";
import { text } from "../strings";

const KIND_LABEL: Record<TrashKind, keyof Strings> = {
  session: "kindSession",
  subagents: "kindSubagents",
  toolResults: "kindToolResults"
};

function Entry({ entry, folder }: { entry: TrashEntry; folder: string }) {
  const t = text();
  return (
    <li class="flex items-center gap-3 border-b border-line-soft px-3 py-2 hover:bg-row-hover">
      <div class="min-w-0 flex-1">
        <p class="truncate font-medium">{entry.title === "" ? t.untitled : entry.title}</p>
        <p class="mt-0.5 truncate text-xs text-muted">
          {t[KIND_LABEL[entry.kind]]} · {folder} · {fill(t.deletedAgo, formatAgo(entry.at))}
        </p>
      </div>
      <span class="shrink-0 text-xs text-muted tabular-nums">{formatBytes(entry.bytes)}</span>
      <Button onClick={() => restoreEntries([entry])}>{t.restore}</Button>
      <Button onClick={() => eraseEntries([entry])}>{t.erase}</Button>
    </li>
  );
}

/** 도구 막대에 놓이는 휴지통의 이름과 비우기 */
export function TrashTools() {
  const t = text();
  const entries = index.value!.trash;
  const size = formatBytes(entries.reduce((sum, entry) => sum + entry.bytes, 0));
  return (
    <>
      <b class="shrink-0">
        {t.viewTrash} · {size}
      </b>
      <span class="min-w-0 flex-1 truncate text-xs text-muted">{t.trashNote}</span>
      <Button disabled={entries.length === 0} onClick={() => eraseEntries()}>
        {t.eraseAll}
      </Button>
    </>
  );
}

export function TrashView() {
  const t = text();
  const data = index.value!;
  const paths = new Map(data.projects.map((project) => [project.name, project.path]));
  const folderOf = (name: string) => {
    const path = paths.get(name);
    return path == null ? name : splitPath(tilde(path, data.userHome)).name;
  };
  const entries = [...data.trash].sort((a, b) => b.at - a.at);

  return (
    <section class="flex h-full min-w-0 flex-col">
      {entries.length === 0 ? (
        <p class="px-3 py-8 text-center text-muted">{t.trashEmpty}</p>
      ) : (
        <ul class="min-h-0 flex-1 overflow-y-auto">
          {entries.map((entry) => (
            <Entry key={entry.id} entry={entry} folder={folderOf(entry.project)} />
          ))}
        </ul>
      )}
    </section>
  );
}
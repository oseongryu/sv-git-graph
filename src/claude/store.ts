import { computed, signal } from "@preact/signals";

import { preferences, savePreferences } from "@/webview/lib/preferences";
import { hostError } from "@/webview/lib/stores";

import type { Index, Project, Session } from "./api";
import { call } from "./api";
import { splitPath, tilde } from "./format";

const DAY_MS = 86_400_000;
/** 이 날수 안에 지워질 세션을 따로 모아 보인다 */
export const SOON_DAYS = 7;
const PROJECT = "project:";
export const TRASH = "trash";

export const index = signal<Index | null>(null);
export const progress = signal<{ done: number; total: number } | null>(null);
/** 왼쪽에서 고른 묶음. 프로젝트는 `project:<폴더 이름>` */
export const view = signal("all");
export const query = signal("");
export const focusedId = signal<string | null>(null);
export const checkedIds = signal<ReadonlySet<string>>(new Set());
/** 이 창의 터미널에 열려 있는 세션 */
export const openHere = signal<ReadonlySet<string>>(new Set());

export type Reason = "empty" | "orphan" | "noFolder";

export type Row = Session & {
  /** 붙인 이름, Claude 가 지은 제목, 첫 요청 순. 없으면 빈 문자열 */
  label: string;
  total: number;
  /** 고정했으면 `null` */
  daysLeft: number | null;
  /** 방금 기록돼 아직 옮길 수 없다 */
  settling: boolean;
  /** 정리해도 될 만한 까닭 */
  reasons: Array<Reason>;
  folder: Project | undefined;
};

const firstLine = (value: string | undefined) => value?.trim().split("\n")[0] ?? "";

export const rows = computed<Array<Row>>(() => {
  const data = index.value;
  if (data === null) {
    return [];
  }
  const projects = new Map(data.projects.map((project) => [project.name, project]));
  const now = Date.now();
  return data.sessions.map((session) => {
    const folder = projects.get(session.project);
    const reasons: Array<Reason> = [];
    if (session.orphan) {
      reasons.push("orphan");
    } else if (session.promptCount === 0 && session.scheduled === 0) {
      reasons.push("empty");
    }
    if (folder?.exists === false) {
      reasons.push("noFolder");
    }
    return {
      ...session,
      label: session.title ?? session.aiTitle ?? firstLine(session.firstPrompt?.text),
      total:
        session.bytes + session.subagents.bytes + session.toolResults.bytes + session.otherBytes,
      daysLeft: session.pinned
        ? null
        : Math.ceil((session.mtime + data.keepDays * DAY_MS - now) / DAY_MS),
      settling: session.freshUntil !== null && session.freshUntil > now,
      reasons,
      folder
    };
  });
});

const FILTERS: Record<string, (row: Row) => boolean> = {
  all: () => true,
  pinned: (row) => row.pinned,
  running: (row) => row.running !== null,
  unfinished: (row) => row.unfinished && row.running === null,
  expiring: (row) => row.daysLeft !== null && row.daysLeft <= SOON_DAYS && row.running === null,
  cleanup: (row) => row.reasons.length > 0 && !row.pinned && row.running === null,
  subagents: (row) => row.subagents.bytes > 0
};

export const projectView = (name: string) => PROJECT + name;
/** 프로젝트를 보고 있지 않으면 빈 글자다 */
export const viewedProject = () =>
  view.value.startsWith(PROJECT) ? view.value.slice(PROJECT.length) : "";

/** 세션이 있는 프로젝트. 최근에 쓴 것부터 */
export const activeProjects = computed(() => {
  const latest = new Map<string, number>();
  for (const row of rows.value) {
    latest.set(row.project, Math.max(latest.get(row.project) ?? 0, row.endedAt));
  }
  return (index.value?.projects ?? [])
    .filter((project) => latest.has(project.name))
    .sort((a, b) => latest.get(b.name)! - latest.get(a.name)!);
});

/** 홈 폴더 아래면 `~` 로 줄인 경로. 폴더를 모르면 프로젝트 이름이다 */
export const projectPath = (project: Project) =>
  project.path === null ? project.name : tilde(project.path, index.value?.userHome ?? "");

export const projectLabel = (project: Project) =>
  project.path === null ? project.name : splitPath(projectPath(project)).name;

export const toggleSidebar = () =>
  savePreferences({ claudeSidebarOpen: !preferences.claudeSidebarOpen.value });

function inView(name: string, row: Row) {
  return name.startsWith(PROJECT)
    ? row.project === name.slice(PROJECT.length)
    : (FILTERS[name]?.(row) ?? false);
}

export type Tally = { count: number; bytes: number };

/** 묶음마다 세션 수와 크기. 하위 기록 묶음의 크기는 하위 기록만 센다 */
export const tallies = computed(() => {
  const found = new Map<string, Tally>();
  const add = (name: string, bytes: number) => {
    const tally = found.get(name) ?? { count: 0, bytes: 0 };
    found.set(name, { count: tally.count + 1, bytes: tally.bytes + bytes });
  };
  for (const row of rows.value) {
    for (const name of Object.keys(FILTERS).filter((each) => inView(each, row))) {
      add(name, name === "subagents" ? row.subagents.bytes : row.total);
    }
    add(projectView(row.project), row.total);
  }
  return found;
});

export const sizeOf = (row: Row) => (view.value === "subagents" ? row.subagents.bytes : row.total);

function matches(row: Row, words: Array<string>) {
  const hay = [row.label, row.firstPrompt?.text, row.lastPrompt, row.cwd, row.note, row.id, row.branch]
    .join("\n")
    .toLowerCase();
  return words.every((word) => hay.includes(word));
}

export const visible = computed<Array<Row>>(() => {
  const words = query.value.toLowerCase().split(/\s+/).filter(Boolean);
  const found = rows.value.filter((row) => inView(view.value, row) && matches(row, words));
  switch (preferences.claudeSort.value) {
    case "size":
      return found.sort((a, b) => sizeOf(b) - sizeOf(a));
    case "name":
      return found.sort((a, b) => a.label.localeCompare(b.label));
    default:
      return found.sort((a, b) => b.endedAt - a.endedAt);
  }
});

export const focused = computed(() => rows.value.find((row) => row.id === focusedId.value) ?? null);
export const checked = computed(() => rows.value.filter((row) => checkedIds.value.has(row.id)));

export function selectView(name: string) {
  view.value = name;
  checkedIds.value = new Set();
  if (!visible.value.some((row) => row.id === focusedId.value)) {
    focusedId.value = null;
  }
}

export function report(error: unknown) {
  hostError.value = error instanceof Error ? error.message : String(error);
}

let loading = false;
let again = false;
let settleTimer: ReturnType<typeof setTimeout> | undefined;

/** 시간이 지나야 풀리는 상태는 파일이 바뀌지 않아 알림이 오지 않는다 */
function reloadWhenSettled() {
  clearTimeout(settleTimer);
  const times = (index.value?.sessions ?? []).flatMap((each) => each.freshUntil ?? []);
  if (times.length > 0) {
    settleTimer = setTimeout(() => void reload(), Math.max(Math.min(...times) - Date.now(), 0) + 500);
  }
}

/** 도는 중에 또 부르면 끝난 뒤 한 번 더 읽는다 */
export async function reload() {
  if (loading) {
    again = true;
    return;
  }
  loading = true;
  try {
    do {
      again = false;
      index.value = await call("index", null);
      hostError.value = null;
    } while (again);
  } catch (error) {
    report(error);
  } finally {
    loading = false;
    progress.value = null;
  }
  reloadWhenSettled();
  const known = new Set(rows.value.map((row) => row.id));
  if (checkedIds.value.size > 0) {
    checkedIds.value = new Set([...checkedIds.value].filter((id) => known.has(id)));
  }
}
import type { HostTheme } from "@/host/contract";
import type { Preferences } from "@/types";
import { host } from "@/host/transport";

export type Prompt = { at: number | null; text: string };

export type Session = {
  /** `~/.claude/projects` 아래의 폴더 이름 */
  project: string;
  id: string;
  /** 대화 기록 없이 폴더만 남았다 */
  orphan: boolean;
  /** `/rename` 으로 붙인 이름 */
  title: string | null;
  aiTitle: string | null;
  firstPrompt: Prompt | null;
  /** 뒤에서부터 400개까지 */
  prompts: Array<Prompt>;
  promptCount: number;
  lastPrompt: string | null;
  startedAt: number | null;
  endedAt: number;
  /** Claude Code 가 지울 때를 정하는 날짜 */
  mtime: number;
  /** 세션을 시작한 폴더 */
  cwd: string | null;
  lastCwd: string | null;
  branch: string | null;
  model: string | null;
  version: string | null;
  compactions: number;
  scheduled: number;
  /** 예약으로 되풀이한 요청 */
  loop: string | null;
  recap: Prompt | null;
  answer: Prompt | null;
  /** 응답이나 도구 실행 도중에 끝났다 */
  unfinished: boolean;
  bytes: number;
  subagents: { bytes: number; count: number };
  toolResults: { bytes: number; count: number };
  otherBytes: number;
  pinned: boolean;
  note: string;
  running: { pid: number; busy: boolean } | null;
  /** 방금 기록된 세션은 이때까지 휴지통으로 옮길 수 없다 */
  freshUntil: number | null;
};

export type Project = {
  name: string;
  /** 세션에서 알아낸 실제 폴더. 모르면 `null` */
  path: string | null;
  exists: boolean | null;
  memory: { bytes: number; files: number } | null;
};

export type TrashKind = "session" | "subagents" | "toolResults";

export type TrashEntry = {
  id: string;
  at: number;
  kind: TrashKind;
  project: string;
  session: string;
  title: string;
  bytes: number;
};

export type Index = {
  home: string;
  userHome: string;
  /** 이 날수만큼 손대지 않은 세션을 Claude Code 가 지운다 */
  keepDays: number;
  /** `false` 면 Claude Code 의 기본값이다 */
  keepDaysSet: boolean;
  projects: Array<Project>;
  sessions: Array<Session>;
  trash: Array<TrashEntry>;
};

export type Target = { project: string; id: string };

type Methods = {
  index: { params: null; result: Index };
  /** 실행 중이거나 방금 기록돼 건너뛴 세션이 `skipped` 에 온다 */
  trash: {
    params: { targets: Array<Target>; kind: TrashKind };
    result: { moved: number; bytes: number; skipped: Array<string> };
  };
  restore: { params: { ids: Array<string> }; result: boolean };
  /** `ids` 가 없으면 모두 지운다 */
  erase: { params: { ids?: Array<string> }; result: boolean };
  rename: { params: Target & { title: string }; result: boolean };
  mark: { params: { id: string; pinned?: boolean; note?: string }; result: boolean };
  /** `null` 이면 Claude Code 의 기본값으로 돌린다 */
  keepDays: { params: { days: number | null }; result: boolean };
  /** `session` 이 없으면 그 프로젝트에서 새 세션을 연다 */
  external: {
    params: { project: string; session?: string; fork?: boolean; folder?: string };
    result: boolean;
  };
  /** 적어 넣은 경로를 폴더로 확인한다. `~` 는 홈 폴더다. 폴더가 아니면 던진다 */
  folder: { params: { path: string }; result: { path: string; project: string; label: string } };
};

export type ClaudeEvent =
  | { event: "claude.updated" }
  | { event: "claude.progress"; done: number; total: number }
  | { event: "theme"; theme: HostTheme }
  | { event: "preferences"; values: Partial<Preferences> };

export const call = host.call as unknown as <M extends keyof Methods>(
  method: M,
  params: Methods[M]["params"]
) => Promise<Methods[M]["result"]>;

export const listen = host.listen as unknown as (handler: (event: ClaudeEvent) => void) => void;
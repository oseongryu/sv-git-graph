import type { GitFileChange } from "@/backend/types";
import type { GitRepo, GitRepoSet, GitRepoState, Preferences, WebviewConfig } from "@/types";

export type HostTheme = "auto" | "dark" | "light";

export type HostInit = {
  config?: Partial<WebviewConfig>;
  theme?: HostTheme;
  initialRepo?: string;
  repoStates?: GitRepoSet;
  /** `savePreferences` 로 받아 둔 값 */
  preferences?: Partial<Preferences>;
  /** 저장소가 없을 때 `git init` 을 받아 줄 폴더 */
  initTarget?: string;
  /** 파일을 편집기로 열 수 있다 */
  canOpenFile?: boolean;
  /** 소스 제어를 보인다. 경로를 글자 그대로 다루도록 `GIT_LITERAL_PATHSPECS` 를 켜야 한다 */
  scm?: boolean;
  /** 터미널을 띄울 수 있다. 첫 번째가 기본 셸이다 */
  terminal?: { shells: Array<Shell>; windowsBuild?: number } | undefined;
  /** 창을 옮길 수 있다. `savePreferences` 로 `window*` 값이 오면 바로 옮긴다 */
  window?: { monitors: Array<Monitor> } | undefined;
  /** 비교와 소스를 열 수 있는 바깥 프로그램. `openDiff`·`openFile` 의 `tool` 로 돌아온다 */
  tools?: Array<{ id: string; name: string }>;
  /** 테마와 언어를 화면에서 고른다. 아니면 호스트가 정한 `theme` 와 `config.locale` 만 따른다 */
  appearance?: boolean;
  /** 창을 띄울 브라우저를 고를 수 있다. 첫 번째가 기본이다 */
  browsers?: Array<{ id: string; name: string }>;
  /** Claude Code 세션을 관리하는 창을 띄울 수 있다 */
  claude?: boolean;
};

export type Monitor = { id: string; primary: boolean; width: number; height: number };

export type Shell = { id: string; name: string };

/** `claude` 는 Claude 세션 화면에서 띄운 것에만 있다. `session` 이 없으면 새 세션, `plain` 이면 Claude 없이 띄운 셸이다 */
export type RunningShell = {
  id: string;
  repo: string;
  shell: string;
  label?: string;
  claude?: { project: string; session?: string; plain?: boolean };
};

export type GitResult = { code: number; stdout: string; stderr: string };

/** 호스트가 구현할 것 전부 — `README.md` 의 계약 표와 같은 목록이다. */
export type HostMethods = {
  init: { params: null; result: HostInit };
  repos: { params: null; result: GitRepo[] };
  git: { params: { repo: string; args: string[] }; result: GitResult };
  /** UTF-8 이 아니면 `null` */
  readConflict: { params: { repo: string; path: string }; result: string | null };
  writeConflict: { params: { repo: string; path: string; content: string }; result: boolean };
  /** 추적하지 않는 파일의 내용. 바이너리이거나 UTF-8 이 아니거나 너무 크면 `null` */
  readUntracked: { params: { repo: string; path: string }; result: string | null };
  /** `canOpenFile` 을 준 호스트만 구현한다. `tool` 은 `tools` 의 값, `custom` 은 설정에 적은 경로, 비어 있으면 호스트가 고른다 */
  openFile: { params: { repo: string; path: string; tool: string }; result: boolean };
  /** `tools` 를 준 호스트만 구현한다. `file.to` 가 `null` 이면 작업 트리의 파일을 그대로 연다 */
  openDiff: { params: { repo: string; file: GitFileChange; tool: string }; result: boolean };
  copy: { params: string; result: boolean };
  /** `terminal` 을 준 호스트만 구현한다. 클립보드의 글자 */
  paste: { params: null; result: string };
  /** `terminal` 을 준 호스트만 구현한다. 이 창에서 띄워 아직 끝나지 않은 셸 */
  terminals: { params: null; result: Array<RunningShell> };
  /** `claude` 를 준 호스트만 구현한다 */
  openClaude: { params: null; result: boolean };
  saveState: { params: { repo: string; state: GitRepoState }; result: boolean };
  /** 바뀐 값만 온다. 저장된 값에 덮어쓴다 */
  savePreferences: { params: Partial<Preferences>; result: boolean };
};

export type HostMethod = keyof HostMethods;

export type HostEvent =
  | { event: "repo.updated"; path: string }
  | { event: "repo.rescan" }
  | { event: "theme"; theme: HostTheme }
  /** 다른 창이 `savePreferences` 로 바꾼 값 */
  | { event: "preferences"; values: Partial<Preferences> };

/** 셸 → 화면 */
export type TerminalMessage =
  /** `sizes` 는 `replay` 의 `at` 번째 글자부터 셸이 쓴 크기. 크기를 알려 주지 않는 호스트는 뺀다 */
  | { type: "ready"; id: string; replay: string; sizes?: Array<{ at: number; cols: number; rows: number }> }
  | { type: "data"; data: string }
  /** 셸의 크기가 바뀌었다. 뒤에 오는 `data` 는 이 크기로 그린 것이다 */
  | { type: "size"; cols: number; rows: number }
  | { type: "exit"; code: number }
  /** 다른 창이 이 셸을 이어받았다 */
  | { type: "moved" }
  | { type: "gone" }
  | { type: "failed"; error: string };

/** 화면 → 셸 */
export type TerminalRequest =
  | { type: "input"; data: string }
  | { type: "resize"; cols: number; rows: number }
  /** 화면에 그린 글자 수 */
  | { type: "ack"; count: number }
  | { type: "kill" };
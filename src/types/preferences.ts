import type { DateFormat } from "./config";

export type PreviewPlace = "tab" | "right" | "bottom";
export type DetailsPlace = "inline" | "bottom";
export type DiffLayout = "auto" | "split" | "inline";
/** `last` 는 닫을 때의 자리, `fixed` 는 고정해 둔 자리 */
export type WindowPlace = "last" | "center" | "left" | "right" | "max" | "fixed";

export type ThemeChoice = "auto" | "dark" | "light";
export type ClaudeSort = "recent" | "size" | "name";
export type ClaudeTerminalPlace = "tab" | "bottom";
export type LocaleChoice = "auto" | "ko" | "en";

/** 사용자가 설정 화면에서 바꾸는 값. 호스트가 저장했다가 `init` 으로 돌려준다. */
export type Preferences = {
  /** 비어 있으면 이 창, `custom` 이면 `diffToolPath`, 그 밖에는 호스트가 준 `tools` 의 값 */
  diffTool: string;
  diffToolPath: string;
  /** 비어 있으면 호스트가 고른다 */
  sourceTool: string;
  sourceToolPath: string;
  previewPlace: PreviewPlace;
  /** 작업 영역에서 미리보기가 차지하는 비율 */
  previewWidth: number;
  previewHeight: number;
  /** 커밋을 고르면 첫 파일을 바로 미리본다 */
  autoPreview: boolean;
  diffLayout: DiffLayout;
  diffCollapse: boolean;
  diffIgnoreSpace: boolean;
  detailsPlace: DetailsPlace;
  /** 픽셀 */
  detailsHeight: number;
  centerDetails: boolean;
  /** 변경 파일을 폴더 없이 한 줄씩 보인다 */
  fileList: boolean;
  showDate: boolean;
  showAuthor: boolean;
  showCommit: boolean;
  dateFormat: DateFormat;
  fetchAndPrune: boolean;
  theme: ThemeChoice;
  locale: LocaleChoice;
  /** 터미널을 뺀 화면의 글씨 크기. 픽셀 */
  fontSize: string;
  scmOpen: boolean;
  /** 픽셀 */
  scmWidth: number;
  /** 창에서 터미널이 차지하는 비율 */
  terminalHeight: number;
  /** 비어 있으면 호스트의 첫 번째 셸 */
  terminalShell: string;
  terminalCopyOnSelect: boolean;
  /** 픽셀 */
  terminalFontSize: string;
  windowPlace: WindowPlace;
  /** 비어 있으면 명령을 실행한 모니터 */
  windowMonitor: string;
  /** 가운데에 띄울 때 모니터에서 차지하는 백분율 */
  windowSize: string;
  /** 비어 있으면 호스트의 첫 번째 브라우저 */
  windowBrowser: string;
  /** Claude 세션 화면의 왼쪽 목록 너비. 픽셀 */
  claudeSidebarWidth: number;
  claudeSidebarOpen: boolean;
  /** Claude 세션 화면의 왼쪽 목록에서 접어 둔 묶음. 쉼표로 잇는다 */
  claudeClosedGroups: string;
  /** Claude 세션 화면에서 상세가 차지하는 비율 */
  claudeDetailWidth: number;
  claudeSort: ClaudeSort;
  /** Claude 세션 화면에서 터미널이 뜨는 자리 */
  claudeTerminalPlace: ClaudeTerminalPlace;
  /** Claude 세션 화면에서 아래에 붙인 터미널이 창에서 차지하는 비율 */
  claudeTerminalHeight: number;
  /** Claude 세션 화면의 터미널에서 Claude Code 가 대체 화면을 쓰지 않는다. 서버는 값이 없으면 켠 것으로 본다 */
  claudeClassicScreen: boolean;
};
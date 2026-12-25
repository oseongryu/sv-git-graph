declare module "*.css";

/** `dist/terminal.js` 의 해시. 빌드할 때 넣는다 */
declare const TERMINAL_INTEGRITY: string;

interface Window {
  /** 언어를 바꾸면 따라 바뀐다. 모듈을 읽을 때가 아니라 그릴 때 읽는다 */
  readonly l10n: import("@/host/l10n").LocalizedStrings;
  /** `dist/terminal.js` 를 받은 뒤에 생긴다 */
  xterm?: typeof import("@/terminal/xterm").xterm;
}
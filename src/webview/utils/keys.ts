export const MAC = /^Mac/.test(navigator.platform);

/** 맥이 ⌘ 조합을 먼저 가져가서 ⌃ 로 받는 키 */
const CONTROL_CODES = new Set(["Backquote", "Tab", "PageUp", "PageDown", "KeyG", "KeyH"]);

/** 단축키의 `Ctrl`. 맥에서는 ⌘ 이고 몇 개만 ⌃ 다. */
export function hasCtrl(event: KeyboardEvent) {
  if (!MAC) {
    return event.ctrlKey || event.metaKey;
  }
  return CONTROL_CODES.has(event.code) ? event.ctrlKey && !event.metaKey : event.metaKey;
}

/** `Ctrl+B` 처럼 적은 글을 맥에서는 기호로 바꾼다. */
export const keyLabel = (text: string) =>
  MAC
    ? text
        .replace(/Ctrl\+(?=(?:Shift\+)?(?:[`GH]|Tab))/g, "⌃")
        .replaceAll("Ctrl+", "⌘")
        .replaceAll("Shift+", "⇧")
        .replaceAll("Alt+", "⌥")
    : text;
const PLACES = [
  "[data-preview=tab] [data-preview-body]",
  "[data-files] [aria-current]",
  "[data-scroller]"
];

export const focusInScm = () => document.activeElement?.closest("[data-scm]") != null;

/** 초점을 보던 파일이나 그래프로 되돌린다. */
export function focusMain() {
  const target = PLACES.map((place) => document.querySelector<HTMLElement>(place)).find(
    (element) => element !== null
  );
  target?.focus({ preventScroll: true });
}
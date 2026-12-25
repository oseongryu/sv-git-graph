const SHADOW_CLASS =
  "pointer-events-none sticky top-8 z-1 h-0 shadow-scroll animate-scroll-shadow";

/**
 * A shade under the table header, shown while the graph is scrolled.
 * It marks the rows that sit above the edge. A scroll timeline drives it, so
 * no scroll listener runs and no re-render happens.
 */
export function ScrollShadow() {
  return <div class={SHADOW_CLASS} aria-hidden="true" />;
}
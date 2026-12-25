import { DESCRIPTION_COLUMN, RESIZABLE_COLUMNS } from "@/webview/constants";

/** Width a resizable column never goes below, in pixels. */
export const MIN_COLUMN = 40;

/** Width the description column never goes below, in pixels. */
const MIN_DESCRIPTION = 64;

/**
 * How much of `delta` the two columns of a boundary take. Nothing, when the
 * table is so narrow that both columns are already under their minimum.
 */
function allowed(delta: number, min: number, max: number): number {
  return min > max ? 0 : Math.min(Math.max(delta, min), max);
}

/** The widths hold one usable width per resizable column. */
export function isColumnWidths(widths: Array<number> | null): widths is Array<number> {
  return (
    widths !== null &&
    widths.length === RESIZABLE_COLUMNS.length &&
    widths.every((width) => Number.isFinite(width) && width > 0)
  );
}

/**
 * Move the boundary between two neighbouring columns by `delta` pixels. Both
 * keep their minimum width, so `moved` is `delta` cut down to what they take.
 * The description column takes the width the others leave, which is why it is
 * measured instead of stored.
 */
export function moveBoundary(
  widths: Array<number>,
  [left, right]: readonly [number, number],
  delta: number,
  description: number
): { widths: Array<number>; moved: number } {
  const next = [...widths];
  const slots = [RESIZABLE_COLUMNS.indexOf(left), RESIZABLE_COLUMNS.indexOf(right)] as const;
  const room = (column: number, slot: number) =>
    column === DESCRIPTION_COLUMN
      ? description - MIN_DESCRIPTION
      : (widths[slot] ?? 0) - MIN_COLUMN;
  const moved = allowed(delta, -room(left, slots[0]), room(right, slots[1]));

  if (slots[0] !== -1) {
    next[slots[0]]! += moved;
  }
  if (slots[1] !== -1) {
    next[slots[1]]! -= moved;
  }
  return { widths: next, moved };
}
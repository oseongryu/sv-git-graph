/** 화살표 키 한 번에 움직이는 픽셀 */
const KEY_STEP = 16;

type SplitterProps = {
  /** 움직이는 방향 */
  axis: "x" | "y";
  /** 놓인 가장자리 */
  edge: "left" | "right" | "top" | "bottom";
  /** 끄는 동안 화면 좌표를 넘긴다 */
  onMove: (position: number) => void;
  onEnd: () => void;
};

const EDGE_CLASS = {
  left: "inset-y-0 -left-0.75 w-1.75 cursor-col-resize",
  right: "inset-y-0 -right-0.75 w-1.75 cursor-col-resize",
  top: "inset-x-0 -top-0.75 h-1.75 cursor-row-resize",
  bottom: "inset-x-0 -bottom-0.75 h-1.75 cursor-row-resize"
};

/** 패널 가장자리를 끌어 크기를 바꾸는 손잡이. */
export function Splitter({ axis, edge, onMove, onEnd }: SplitterProps) {
  const at = (event: PointerEvent) => (axis === "x" ? event.clientX : event.clientY);

  function nudge(event: KeyboardEvent & { currentTarget: HTMLElement }) {
    const back = axis === "x" ? "ArrowLeft" : "ArrowUp";
    const forward = axis === "x" ? "ArrowRight" : "ArrowDown";
    if (event.key !== back && event.key !== forward) {
      return;
    }
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    const middle = axis === "x" ? box.x + box.width / 2 : box.y + box.height / 2;
    onMove(middle + (event.key === back ? -KEY_STEP : KEY_STEP));
    onEnd();
  }

  return (
    <div
      role="separator"
      aria-orientation={axis === "x" ? "vertical" : "horizontal"}
      aria-label={window.l10n.resize}
      tabIndex={0}
      class={`absolute z-4 touch-none outline-none transition-colors delay-150 hover:bg-focus focus-visible:bg-focus active:bg-focus ${EDGE_CLASS[edge]}`}
      onPointerDown={(event) => {
        if (event.button === 0) {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
        }
      }}
      onMouseDown={(event) => event.preventDefault()}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          onMove(at(event));
        }
      }}
      onLostPointerCapture={onEnd}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={nudge}
    />
  );
}
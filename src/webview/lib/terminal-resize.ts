import type { Terminal } from "@xterm/xterm";

/** xterm 이 형에 내놓지 않는 버퍼. 모양이 다르면 겹친 줄을 그대로 둔다 */
type Buffer = {
  ybase: number;
  ydisp: number;
  savedY: number;
  lines: {
    length: number;
    get(at: number): object | undefined;
    splice(start: number, count: number, ...lines: Array<object>): void;
  };
};
type Internals = { _core?: { buffer?: Buffer; _viewport?: { queueSync?(): void } } };

/** 크기를 바꾼 때의 화면 첫 줄. 이 위와 아래가 겹칠 수 있다 */
type Seam = {
  buffer: Buffer;
  /** 바로 윗줄. 화면의 줄과 달리 지워지지 않아 자리를 찾는 데 쓴다. 맨 위면 `null` */
  above: object | null;
  rows: number;
  /** 마지막에 바꾼 것만 이때까지 아래쪽이 화면에 있어도 지운다. 나머지는 양쪽이 모두 위로 넘어가야 지운다 */
  until: number;
  /** 위에서 지운 줄. 아래쪽 같은 줄이 화면을 벗어날 때까지 갖고 있는다 */
  removed?: { lines: Array<object>; texts: Array<string> };
};

/** 색 구성이 바뀌면 알려 달라는 요청. Claude Code 가 떠 있는 동안 켜 둔다 */
const THEME_REPORTS = 2031;
const REPAINT_MS = 2000;

/**
 * 크기를 바꾸는 함수를 만든다. 그 뒤 프로그램이 화면을 통째로 다시 그려 위로 넘어간 줄과 겹치면 한쪽을 지운다.
 * 남긴 쪽이 화면에서 덮어써지면 지운 줄을 되돌린다. `repaints` 는 그런 프로그램이 이미 떠 있는지다.
 */
export function createResizer(term: Terminal, repaints: boolean) {
  const core = () => (term as Internals)._core;
  const plain = () => term.buffer.active.type === "normal";
  let seams: Array<Seam> = [];

  const watch = (final: string, value: boolean) =>
    term.parser.registerCsiHandler({ prefix: "?", final }, (params) => {
      if (params.includes(THEME_REPORTS)) {
        repaints = value;
      }
      return false;
    });
  watch("h", true);
  watch("l", false);

  function locate({ buffer, above }: Seam) {
    if (above === null) {
      return 0;
    }
    for (let at = buffer.ybase; at > 0; at--) {
      if (buffer.lines.get(at - 1) === above) {
        return at;
      }
    }
    return undefined;
  }

  const texts = (start: number, count: number) =>
    Array.from(
      { length: count },
      (_, i) => term.buffer.normal.getLine(start + i)?.translateToString(true) ?? ""
    );

  /** 같은 줄만 이어지는 출력은 겹친 것으로 보지 않는다 */
  const varied = (lines: Array<string>) => new Set(lines.filter(Boolean)).size > 1;

  /** `top` 바로 위와 바로 아래에 똑같이 있는 줄 수 */
  function repeated(top: number, rows: number) {
    const size = Math.min(rows, top);
    const above = texts(top - size, size);
    const below = texts(top, size);
    for (let count = size; count > 1; count--) {
      if (above.slice(size - count).every((line, i) => line === below[i])) {
        return varied(below.slice(0, count)) ? count : 0;
      }
    }
    return 0;
  }

  /** `top` 부터 `count` 줄이 바로 위 `rows` 줄 안에 그대로 있다. 다시 그린 것이 다음 크기로 넘어가며 잘린 것이다 */
  function contained(top: number, count: number, rows: number) {
    const size = Math.min(rows, top);
    const above = texts(top - size, size);
    const below = texts(top, count);
    return (
      varied(below) &&
      above.some((_, start) => start + count <= size && below.every((line, i) => line === above[start + i]))
    );
  }

  function replace(buffer: Buffer, start: number, count: number, lines: Array<object> = []) {
    const before = buffer.lines.length;
    buffer.lines.splice(start, count, ...lines);
    const moved = buffer.lines.length - before;
    if (buffer.ydisp === buffer.ybase || buffer.ydisp >= start + count) {
      buffer.ydisp += moved;
    } else {
      buffer.ydisp = Math.min(buffer.ydisp, start);
    }
    buffer.ybase += moved;
    buffer.savedY = Math.max(buffer.savedY + moved, 0);
    core()?._viewport?.queueSync?.();
    term.refresh(0, term.rows - 1);
  }

  function restore(seam: Seam) {
    const top = locate(seam);
    if (seam.removed !== undefined && top !== undefined) {
      const { lines } = seam.removed;
      replace(seam.buffer, top, 0, lines);
      seam.above = lines.at(-1)!;
    }
    delete seam.removed;
  }

  /** 더 볼 것이 있으면 `true` */
  function check(seam: Seam, next: Seam | undefined): boolean {
    const { buffer, rows, removed } = seam;
    const top = locate(seam);
    if (top === undefined) {
      return seams.at(-1)!.removed !== undefined;
    }
    if (removed !== undefined) {
      const { length } = removed.texts;
      if (texts(top, length).every((line, i) => line === removed.texts[i])) {
        return top + length > buffer.ybase;
      }
      restore(seam);
      return check(seam, next);
    }
    const cut = next === undefined ? 0 : (locate(next) ?? top) - top;
    if (next !== undefined && next.removed === undefined && cut > 1 && contained(top, cut, rows)) {
      replace(buffer, top, cut);
      next.above = seam.above;
      return false;
    }
    const count = repeated(top, rows);
    const settled = top + (count || rows) <= buffer.ybase;
    if (count > 0 && (settled || (next === undefined && Date.now() < seam.until))) {
      const start = top - count;
      if (!settled) {
        const lines = Array.from({ length: count }, (_, i) => buffer.lines.get(start + i)!);
        seam.removed = { lines, texts: texts(start, count) };
      }
      replace(buffer, start, count);
      seam.above = start === 0 ? null : buffer.lines.get(start - 1)!;
    }
    return !settled;
  }

  function tidy() {
    if (seams.length > 0 && plain()) {
      const buffer = core()?.buffer;
      seams = seams.filter((seam) => seam.buffer === buffer);
      seams = seams.filter((seam, i) => check(seam, seams[i + 1]));
    }
  }
  term.onWriteParsed(tidy);

  return function resize(cols: number, rows: number) {
    if (cols === term.cols && rows === term.rows) {
      return;
    }
    tidy();
    const buffer = plain() ? core()?.buffer : undefined;
    if (buffer?.lines?.splice === undefined) {
      term.resize(cols, rows);
      return;
    }
    seams.forEach(restore);
    const base = buffer.ybase;
    const first = buffer.lines.get(base);
    const known = repaints && cols === term.cols ? repeated(base, term.rows) : 0;
    term.resize(cols, rows);

    // 화면이 낮아지며 위로 밀린 줄 가운데 이미 위에 있는 것
    const pushed = Math.min(buffer.ybase - base, known);
    if (pushed > 0 && buffer.lines.get(base) === first) {
      replace(buffer, base, pushed);
    }
    if (repaints && buffer.ybase > 0) {
      const above = buffer.lines.get(buffer.ybase - 1)!;
      seams = seams.filter((seam) => seam.above !== above);
      seams.push({ buffer, above, rows, until: Date.now() + REPAINT_MS });
    }
  };
}
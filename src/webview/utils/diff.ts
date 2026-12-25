export type DiffLine = { no: number; text: string };
export type DiffRow =
  | { kind: "same"; left: DiffLine; right: DiffLine }
  | { kind: "change"; left: DiffLine | null; right: DiffLine | null }
  | { kind: "gap" }
  /** 접어 둔 줄들. `id` 는 접히기 전 첫 줄의 자리다 */
  | { kind: "fold"; id: number; count: number };

/** unified diff 한 파일분을 좌우 짝지은 행으로 바꾼다. */
export function parseDiff(diff: string): DiffRow[] {
  const rows: DiffRow[] = [];
  let removed: DiffLine[] = [];
  let added: DiffLine[] = [];
  let left = 0;
  let right = 0;
  let inHunk = false;

  const flush = () => {
    for (let i = 0; i < Math.max(removed.length, added.length); i++) {
      rows.push({ kind: "change", left: removed[i] ?? null, right: added[i] ?? null });
    }
    removed = [];
    added = [];
  };

  for (const line of diff.replace(/\n$/, "").split("\n")) {
    const header = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (header !== null) {
      flush();
      left = Number(header[1]);
      right = Number(header[2]);
      if (left > 1 || right > 1 || inHunk) {
        rows.push({ kind: "gap" });
      }
      inHunk = true;
      continue;
    }
    if (!inHunk) {
      continue;
    }

    const text = line.slice(1).replace(/\r$/, "");
    if (line.startsWith("-")) {
      removed.push({ no: left++, text });
    } else if (line.startsWith("+")) {
      added.push({ no: right++, text });
    } else if (line.startsWith(" ")) {
      flush();
      rows.push({ kind: "same", left: { no: left++, text }, right: { no: right++, text } });
    }
  }
  flush();
  return rows;
}

/** 두 줄에서 달라진 가운데 구간 `[시작, 왼쪽 끝, 오른쪽 끝]`. */
export function changedRange(left: string, right: string): [number, number, number] {
  let start = 0;
  while (start < left.length && start < right.length && left[start] === right[start]) {
    start++;
  }
  let end = 0;
  while (
    end < left.length - start &&
    end < right.length - start &&
    left[left.length - 1 - end] === right[right.length - 1 - end]
  ) {
    end++;
  }
  return [start, left.length - end, right.length - end];
}

/** 변경 앞뒤로 남기는 줄 수 */
const FOLD_CONTEXT = 3;
/** 이보다 적으면 접지 않는다 */
const FOLD_MIN = 4;

/** 바뀌지 않은 줄이 길게 이어진 곳을 접는다. `opened` 에 든 자리는 펼친 채로 둔다. */
export function foldRows(rows: DiffRow[], opened: ReadonlySet<number>): DiffRow[] {
  const out: DiffRow[] = [];
  for (let start = 0; start < rows.length; ) {
    let end = start;
    while (rows[end]?.kind === "same") {
      end++;
    }
    if (end === start) {
      out.push(rows[start++]!);
      continue;
    }
    const from = start === 0 ? 0 : start + FOLD_CONTEXT;
    const to = end === rows.length ? end : end - FOLD_CONTEXT;
    if (to - from < FOLD_MIN || opened.has(from) || end - start === rows.length) {
      out.push(...rows.slice(start, end));
    } else {
      out.push(...rows.slice(start, from), { kind: "fold", id: from, count: to - from });
      out.push(...rows.slice(to, end));
    }
    start = end;
  }
  return out;
}
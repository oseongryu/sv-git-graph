import { useMemo, useState } from "preact/hooks";

import type { DiffLine, DiffRow } from "@/webview/utils/diff";
import { changedRange, foldRows } from "@/webview/utils/diff";
import type { Token } from "@/webview/utils/highlight";

const NUMBER_CLASS = "select-none px-2 text-right align-top text-muted";
const TEXT_CLASS = "px-2 align-top whitespace-pre-wrap wrap-anywhere select-text";
const BAR_CLASS = "bg-btn px-2 text-center text-muted select-none";

/** 한 번에 그리는 줄 수. 화면 밖 묶음은 브라우저가 배치를 건너뛴다. */
const CHUNK = 200;
const LINE_HEIGHT = 20;

type Side = "left" | "right";

type Shape = "split" | "inline";

const COLUMNS: Record<Shape, Array<"number" | "text">> = {
  split: ["number", "text", "number", "text"],
  inline: ["number", "number", "text"]
};

type CodeRow = Extract<DiffRow, { left: DiffLine | null }>;
type Colours = ReadonlyMap<DiffLine, Array<Token>>;

const LINE_COLOUR: Record<Side, string> = { left: "bg-diff-del", right: "bg-diff-add" };
const TEXT_COLOUR: Record<Side, string> = { left: "bg-diff-del-text", right: "bg-diff-add-text" };

/** 색 조각을 바뀐 구간의 경계에서 한 번 더 자른다. */
function pieces(tokens: Array<Token>, start: number, end: number) {
  const out: Array<Token & { changed: boolean }> = [];
  let at = 0;
  for (const { text, colour } of tokens) {
    const cuts = [0, start - at, end - at, text.length].map((cut) =>
      Math.min(Math.max(cut, 0), text.length)
    );
    for (let i = 0; i < 3; i++) {
      const part = text.slice(cuts[i], cuts[i + 1]);
      if (part !== "") {
        out.push({ text: part, colour, changed: i === 1 });
      }
    }
    at += text.length;
  }
  return out;
}

function LineText({ row, side, colours }: { row: CodeRow; side: Side; colours: Colours }) {
  const line = row[side];
  if (line === null) {
    return null;
  }
  const tokens = colours.get(line) ?? [{ text: line.text, colour: "" }];
  const paired = row.kind === "change" && row.left !== null && row.right !== null;
  const [start, leftEnd, rightEnd] = paired
    ? changedRange(row.left!.text, row.right!.text)
    : [0, 0, 0];

  return (
    <>
      {pieces(tokens, start, side === "left" ? leftEnd : rightEnd).map(
        ({ text, colour, changed }, index) =>
          colour === "" && !changed ? (
            text
          ) : (
            <span key={index} class={`${colour} ${changed ? TEXT_COLOUR[side] : ""}`}>
              {text}
            </span>
          )
      )}
    </>
  );
}

function SplitCells({ row, side, colours }: { row: CodeRow; side: Side; colours: Colours }) {
  const line = row[side];
  const colour = row.kind === "same" ? "" : line === null ? "bg-btn" : LINE_COLOUR[side];
  return (
    <>
      <td
        class={`${NUMBER_CLASS} ${colour} ${side === "right" ? "border-l border-line-soft" : ""}`}
      >
        {line?.no}
      </td>
      <td class={`${TEXT_CLASS} ${colour}`}>
        <LineText row={row} side={side} colours={colours} />
      </td>
    </>
  );
}

function InlineCells({ row, side, colours }: { row: CodeRow; side: Side; colours: Colours }) {
  const same = row.kind === "same";
  const colour = same ? "" : LINE_COLOUR[side];
  return (
    <>
      <td class={`${NUMBER_CLASS} ${colour}`}>{same || side === "left" ? row.left?.no : ""}</td>
      <td class={`${NUMBER_CLASS} ${colour}`}>{same || side === "right" ? row.right?.no : ""}</td>
      <td class={`${TEXT_CLASS} ${colour}`}>
        <LineText row={row} side={side} colours={colours} />
      </td>
    </>
  );
}

type Rendered = { row: DiffRow; side: Side };

/** 인라인에서는 이어진 변경 묶음의 삭제 줄을 모두 앞에 둔다. */
function inlineOrder(rows: DiffRow[]): Rendered[] {
  const out: Rendered[] = [];
  let added: Rendered[] = [];
  for (const row of rows) {
    if (row.kind !== "change") {
      out.push(...added, { row, side: "right" });
      added = [];
      continue;
    }
    if (row.left !== null) {
      out.push({ row, side: "left" });
    }
    if (row.right !== null) {
      added.push({ row, side: "right" });
    }
  }
  return [...out, ...added];
}

export function DiffTable({
  rows,
  colours,
  shape,
  collapse
}: {
  rows: DiffRow[];
  colours: Colours;
  shape: Shape;
  collapse: boolean;
}) {
  const [opened, setOpened] = useState<ReadonlySet<number>>(() => new Set());
  const chunks = useMemo(() => {
    const folded = collapse ? foldRows(rows, opened) : rows;
    const rendered: Rendered[] = shape === "split"
      ? folded.map((row) => ({ row, side: "right" }))
      : inlineOrder(folded);
    const starts = rendered.map(
      ({ row }, index) => row.kind === "change" && rendered[index - 1]?.row.kind !== "change"
    );
    return Array.from({ length: Math.ceil(rendered.length / CHUNK) }, (_, index) => {
      const from = index * CHUNK;
      return rendered
        .slice(from, from + CHUNK)
        .map((item, offset) => ({ ...item, starts: starts[from + offset] === true }));
    });
  }, [rows, shape, collapse, opened]);

  const digits = String(rows.length).length;
  const numberWidth = `width: calc(${Math.max(digits, 3)}ch + 1rem)`;

  return (
    <div class="font-mono leading-5 [tab-size:4]">
      {chunks.map((chunk, index) => (
        <div
          key={index}
          class="[content-visibility:auto]"
          style={`contain-intrinsic-size: auto ${chunk.length * LINE_HEIGHT}px`}
        >
          <table class="w-full table-fixed border-collapse">
            <colgroup>
              {COLUMNS[shape].map((column, at) => (
                <col key={at} style={column === "number" ? numberWidth : undefined} />
              ))}
            </colgroup>
            <tbody>
              {chunk.map(({ row, side, starts }, at) => (
                <tr key={at} data-change={starts ? "" : undefined}>
                  {row.kind === "gap" ? (
                    <td colSpan={COLUMNS[shape].length} class={BAR_CLASS}>
                      ⋯
                    </td>
                  ) : row.kind === "fold" ? (
                    <td colSpan={COLUMNS[shape].length} class={`${BAR_CLASS} hover:bg-btn-hover`}>
                      <button
                        type="button"
                        class="w-full cursor-pointer"
                        onClick={() => setOpened(new Set([...opened, row.id]))}
                      >
                        {window.l10n.diffUnfold.replace("{0}", String(row.count))}
                      </button>
                    </td>
                  ) : shape === "split" ? (
                    <>
                      <SplitCells row={row} side="left" colours={colours} />
                      <SplitCells row={row} side="right" colours={colours} />
                    </>
                  ) : (
                    <InlineCells row={row} side={side} colours={colours} />
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
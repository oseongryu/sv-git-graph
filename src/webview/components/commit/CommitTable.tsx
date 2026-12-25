import { Fragment } from "preact";
import { useMemo } from "preact/hooks";

import type { GitCommitNode } from "@/backend/types";
import { DetailsRow } from "@/webview/components/commit/CommitDetails";
import { CommitGraph } from "@/webview/components/commit/CommitGraph";
import { CommitRow } from "@/webview/components/commit/CommitRow";
import type { ColumnResize } from "@/webview/components/commit/useColumnResize";
import { useColumnResize } from "@/webview/components/commit/useColumnResize";
import { ScrollShadow } from "@/webview/components/ui/ScrollShadow";
import { TABLE_HEADER_HEIGHT } from "@/webview/constants";
import { GRAPH_PADDING } from "@/webview/graph/constants";
import { computeGraphLayout } from "@/webview/graph/layout";
import { branchColour } from "@/webview/graph/palette";
import type { GraphExpansion } from "@/webview/graph/types";
import { graphWidth } from "@/webview/graph/utils";
import { openContextMenu, selectCommit } from "@/webview/lib/actions";
import { visibleColumns } from "@/webview/lib/columns";
import { preferences, savePreferences } from "@/webview/lib/preferences";
import { columnWidths, detailsTarget } from "@/webview/lib/stores";

type CommitTableProps = {
  commits: Array<GitCommitNode>;
  head: string | null;
  headBranch: string | null;
};

const HEADER_CLASS =
  "sticky top-0 z-2 h-8 overflow-hidden bg-editor px-3 text-left font-semibold" +
  " shadow-[inset_0_-1px_0_var(--color-line)]" +
  " text-ellipsis whitespace-nowrap";

const HANDLE_CLASS = "absolute top-0 h-full w-1.5 cursor-col-resize";

/** Distance over which the graph fades out, where the column cuts it off. */
const GRAPH_FADE = 12;

const GRAPH_CLIP =
  `width: var(--col-graph); top: ${TABLE_HEADER_HEIGHT}px;` +
  ` mask-image: linear-gradient(to right, black calc(100% - ${GRAPH_FADE}px), transparent)`;

const COLUMN_WIDTHS = [
  "width: var(--col-graph)",
  undefined,
  "width: var(--col-date)",
  "width: var(--col-author)",
  "width: var(--col-commit)"
];

function columnMenu() {
  return (["showDate", "showAuthor", "showCommit"] as const).map((key, index) => ({
    title: [window.l10n.date, window.l10n.author, window.l10n.commit][index]!,
    checked: preferences[key].value,
    onClick: () => savePreferences({ [key]: !preferences[key].value })
  }));
}

/** Keep room for the graph, and for the column title when the graph is narrow. */
const MIN_GRAPH_COLUMN = 64;

/**
 * Grip that moves the boundary after column `boundary`. Both columns of a
 * boundary hold one, because a header cuts off what leaves it. The right one
 * draws the line between the two columns, the left one only widens the grip.
 */
function ResizeHandle({
  boundary,
  side,
  resize
}: {
  boundary: number;
  side: "left" | "right";
  resize: ColumnResize;
}) {
  return (
    <span
      role="separator"
      aria-orientation="vertical"
      tabIndex={side === "left" ? 0 : undefined}
      class={`${HANDLE_CLASS} ${side === "left" ? "left-0 border-l border-line-soft" : "right-0"}`}
      onMouseDown={(event) => resize.startResize(boundary, event)}
      onKeyDown={(event) => resize.nudge(boundary, event)}
    />
  );
}

export function CommitTable({ commits, head, headBranch }: CommitTableProps) {
  const layout = useMemo(() => computeGraphLayout(commits, head), [commits, head]);
  const messages = useMemo(
    () => new Map(commits.map((commit) => [commit.hash, commit.message])),
    [commits]
  );
  const stashRows = useMemo(
    () => new Set(commits.flatMap((commit, row) => (commit.stash === undefined ? [] : [row]))),
    [commits]
  );
  const graphColumn = Math.max(graphWidth(layout) + GRAPH_PADDING, MIN_GRAPH_COLUMN);
  const resize = useColumnResize(graphColumn);
  const sized = columnWidths.value !== null;

  const target = detailsTarget.value;
  const inline = preferences.detailsPlace.value === "inline";
  const selectedRow = commits.findIndex((commit) => commit.hash === target?.hash);
  const expandedRow = inline ? selectedRow : -1;
  const expansion: GraphExpansion | null =
    expandedRow === -1 ? null : { row: expandedRow, height: preferences.detailsHeight.value };

  const columns = visibleColumns.value;
  const titles = [
    window.l10n.graph,
    window.l10n.description,
    window.l10n.date,
    window.l10n.author,
    window.l10n.commit
  ];

  return (
    <div class="relative" ref={resize.containerRef}>
      <div class="pointer-events-none absolute left-0 overflow-hidden" style={GRAPH_CLIP}>
        <CommitGraph layout={layout} stashRows={stashRows} expansion={expansion} />
      </div>
      <ScrollShadow />
      <table
        class={`w-full cursor-default border-collapse text-ui select-none ${
          sized ? "table-fixed" : ""
        }`}
      >
        <colgroup>
          {columns.map((column) => (
            <col key={column} style={COLUMN_WIDTHS[column]} />
          ))}
        </colgroup>
        <thead>
          <tr
            ref={resize.headRef}
            class={resize.resizing ? "cursor-col-resize" : ""}
            onContextMenu={(event) => openContextMenu(event, "columns", columnMenu())}
          >
            {columns.map((column, index) => (
              <th key={column} class={HEADER_CLASS}>
                {index > 0 && <ResizeHandle boundary={index - 1} side="left" resize={resize} />}
                {titles[column]}
                {index < columns.length - 1 && (
                  <ResizeHandle boundary={index} side="right" resize={resize} />
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {commits.map((commit, index) => (
            <Fragment key={commit.hash}>
              <CommitRow
                commit={commit}
                isHead={commit.hash === head}
                headBranch={headBranch}
                messages={messages}
                colour={branchColour(layout.vertices[index]?.colour ?? 0)}
                expanded={index === selectedRow || commit.hash === target?.compareWith}
                onSelect={(compare) => selectCommit(commit.hash, compare)}
              />
              {index === expandedRow && <DetailsRow />}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useRef } from "preact/hooks";

import type { GitCommitDetails } from "@/backend/types";
import { abbrevCommit } from "@/backend/utils/string";
import { FileTree } from "@/webview/components/commit/FileTree";
import { HeightSplitter } from "@/webview/components/preview/splitters";
import { IconButton } from "@/webview/components/ui/IconButton";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { Loading } from "@/webview/components/ui/Loading";
import { Splitter } from "@/webview/components/ui/Splitter";
import { ROW_HEIGHT, TABLE_HEADER_HEIGHT } from "@/webview/constants";
import {
  closeDetails,
  detailsRange,
  isOpenDetails,
  openDetails,
  scrollToCommit
} from "@/webview/lib/actions";
import { visibleColumns } from "@/webview/lib/columns";
import { preferences, savePreferences } from "@/webview/lib/preferences";
import { changes, commitList, detailsTarget } from "@/webview/lib/stores";
import { panelPlace } from "@/webview/lib/tabs";
import { getFullDate } from "@/webview/utils/date";
import { buildFileTree, listFiles } from "@/webview/utils/fileTree";
import { format } from "@/webview/utils/format";

/** Height of the line that closes the view off, in pixels. */
const SEPARATOR_HEIGHT = 2;

/** Gap kept between the details view and the edge of the graph, in pixels. */
const SCROLL_GAP = 8;

const MIN_HEIGHT = 120;
const MAX_HEIGHT = 900;

const setHeight = (height: number) => {
  preferences.detailsHeight.value = Math.round(Math.min(Math.max(height, MIN_HEIGHT), MAX_HEIGHT));
};

const saveHeight = () => savePreferences({ detailsHeight: preferences.detailsHeight.value });

/** 상세와 그 커밋의 행이 함께 보이게 그래프를 굴린다. */
function reveal(details: HTMLElement, center: boolean) {
  const scroller = details.closest("[data-scroller]");
  if (scroller === null) {
    return;
  }
  const view = scroller.getBoundingClientRect();
  const top = view.top + TABLE_HEADER_HEIGHT;
  const box = details.getBoundingClientRect();
  const above = box.top - ROW_HEIGHT - top;
  const below = box.bottom + SCROLL_GAP - view.bottom;

  if (center) {
    scroller.scrollBy({ top: Math.min((box.top + box.bottom - top - view.bottom) / 2, above) });
  } else if (above < 0 || below > 0) {
    scroller.scrollBy({ top: above < 0 ? above : Math.min(below, above) });
  }
}

/** One "Label: {0}" row of the summary, with the label in bold. */
function DetailRow({ template, children }: { template: string; children: ComponentChildren }) {
  const [label, after = ""] = template.split("{0}");

  return (
    <div class="truncate">
      <b>{label}</b>
      {children}
      {after}
    </div>
  );
}

function Parent({ hash }: { hash: string }) {
  const listed = commitList.value?.some((commit) => commit.hash === hash);
  return listed ? (
    <button
      type="button"
      class="mr-2 cursor-pointer underline"
      title={hash}
      onClick={() => openDetails(hash)}
    >
      {abbrevCommit(hash)}
    </button>
  ) : (
    <span class="mr-2" title={hash}>
      {abbrevCommit(hash)}
    </span>
  );
}

function CommitSummary({ details }: { details: GitCommitDetails }) {
  return (
    <>
      <DetailRow template={window.l10n.detailCommit}>{details.hash}</DetailRow>
      <DetailRow template={window.l10n.detailParents}>
        {details.parents.map((hash) => (
          <Parent key={hash} hash={hash} />
        ))}
      </DetailRow>
      <DetailRow template={window.l10n.detailAuthor}>
        {details.author} &lt;
        <a class="text-inherit underline" href={`mailto:${encodeURIComponent(details.email)}`}>
          {details.email}
        </a>
        &gt;
      </DetailRow>
      <DetailRow template={window.l10n.detailDate}>{getFullDate(details.date)}</DetailRow>
      <DetailRow template={window.l10n.detailCommitter}>{details.committer}</DetailRow>
      <p class="mt-4 whitespace-pre-wrap wrap-anywhere">{details.body}</p>
    </>
  );
}

function RangeSummary() {
  const target = detailsTarget.value;
  if (target === null) {
    return null;
  }
  const { from, to } = detailsRange(target);
  return (
    <p>
      {format(
        window.l10n.compareTitle,
        <b>{abbrevCommit(from)}</b>,
        <b>{to === null ? window.l10n.workingTree : abbrevCommit(to)}</b>
      )}
    </p>
  );
}

/** 커밋 요약과 변경 파일. 새 커밋을 읽는 동안에는 앞의 내용을 흐리게 남겨 둔다. */
function DetailsBody() {
  const loaded = changes.value;
  const files = loaded?.files ?? null;
  const asList = preferences.fileList.value;
  const nodes = useMemo(
    () => (files === null ? [] : asList ? listFiles(files) : buildFileTree(files)),
    [files, asList]
  );

  if (loaded === null || files === null) {
    return <Loading class="animate-late h-full" />;
  }

  return (
    <div
      class={`@container h-full bg-btn text-ui leading-4.5 whitespace-normal ${
        isOpenDetails(loaded.key) ? "" : "animate-stale"
      }`}
    >
      <div class="flex h-full @max-md:flex-col">
        <div class="shrink-0 overflow-auto border-line p-2.5 select-text @max-md:max-h-2/5 @max-md:border-b @md:w-9/20 @md:border-r">
          {loaded.details === null ? <RangeSummary /> : <CommitSummary details={loaded.details} />}
        </div>
        <div class="flex min-h-0 min-w-0 grow flex-col">
          <div class="flex shrink-0 items-center gap-1 border-b border-line-soft px-2.5 py-0.5 text-muted">
            <span class="flex-1 truncate" title={window.l10n.compareHint}>
              {window.l10n.fileCount.replace("{0}", String(files.length))}
            </span>
            <IconButton
              title={asList ? window.l10n.fileTreeView : window.l10n.fileListView}
              onClick={() => savePreferences({ fileList: !asList })}
            >
              <LineIcon name={asList ? "tree" : "list"} />
            </IconButton>
            <IconButton title={window.l10n.close} onClick={closeDetails}>
              <LineIcon name="close" />
            </IconButton>
          </div>
          <div data-files class="grow overflow-x-hidden overflow-y-auto py-1">
            {files.length === 0 ? (
              <p class="px-2.5 py-1 text-muted">{window.l10n.noChanges}</p>
            ) : (
              <FileTree nodes={nodes} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** 커밋 바로 아래에 끼우는 상세. 그래프가 이 높이에 맞춰 그려진다. */
export function DetailsRow() {
  const row = useRef<HTMLTableRowElement>(null);
  const height = preferences.detailsHeight.value;
  const panel = panelPlace.value;

  useEffect(() => reveal(row.current!, preferences.centerDetails.value), []);
  useEffect(() => reveal(row.current!, false), [panel]);

  return (
    <tr ref={row} data-details style={`height: ${height}px`}>
      <td />
      <td
        colSpan={visibleColumns.value.length - 1}
        class="relative border-b-2 border-l border-line p-0 align-top"
      >
        <div class="overflow-hidden" style={`height: ${height - SEPARATOR_HEIGHT}px`}>
          <DetailsBody />
        </div>
        <Splitter
          axis="y"
          edge="bottom"
          onMove={(y) => setHeight(y - row.current!.getBoundingClientRect().top)}
          onEnd={saveHeight}
        />
      </td>
    </tr>
  );
}

/** 그래프 아래에 붙는 상세. 미리보기도 아래에 있으면 높이를 함께 쓴다. */
export function DetailsDock({ joined }: { joined: boolean }) {
  const dock = useRef<HTMLElement>(null);
  const hash = detailsTarget.value?.hash;

  useEffect(() => {
    if (hash !== undefined) {
      scrollToCommit(hash, "nearest");
    }
  }, [hash]);

  return (
    <section
      ref={dock}
      data-details
      class="relative min-h-0 min-w-0 border-t border-line [grid-area:details]"
      style={joined ? undefined : `height: ${preferences.detailsHeight.value}px; max-height: 70vh`}
    >
      {joined ? (
        <HeightSplitter />
      ) : (
        <Splitter
          axis="y"
          edge="top"
          onMove={(y) => setHeight(dock.current!.getBoundingClientRect().bottom - y)}
          onEnd={saveHeight}
        />
      )}
      <DetailsBody />
    </section>
  );
}
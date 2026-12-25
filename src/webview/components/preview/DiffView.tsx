import type { RefObject } from "preact";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";

import type { GitFileChange } from "@/backend/types";
import { DiffTable } from "@/webview/components/preview/DiffTable";
import { baseName, rangeLabel } from "@/webview/components/preview/labels";
import { PreviewPane, useJump } from "@/webview/components/preview/PreviewPane";
import { IconButton } from "@/webview/components/ui/IconButton";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { openMenuBelow } from "@/webview/lib/actions";
import { preferences, savePreferences } from "@/webview/lib/preferences";
import { neighbours, stepFile } from "@/webview/lib/preview";
import type { DiffTab } from "@/webview/lib/tabs";
import { keptScroll } from "@/webview/lib/tabs";
import { canChooseTool, canOpenFile, openInEditor, otherTools } from "@/webview/lib/tools";
import { parseDiff } from "@/webview/utils/diff";
import { highlightRows } from "@/webview/utils/highlight";

/** "자동" 에서 이보다 넓으면 나란히 보인다. */
const SPLIT_WIDTH = 900;

function useWide(box: RefObject<HTMLElement>) {
  const [wide, setWide] = useState(false);

  useLayoutEffect(() => {
    const element = box.current!;
    const measure = () => setWide(element.clientWidth >= SPLIT_WIDTH);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return wide;
}

/**
 * 파일을 새로 열면 첫 변경이 보이는 자리에서, 보던 탭으로 돌아오면 보던 자리에서 시작한다.
 * 같은 파일을 다시 읽었으면 그대로 둔다.
 */
function useFirstChange(scroller: RefObject<HTMLElement>, key: string, wide: boolean) {
  useLayoutEffect(() => {
    const box = scroller.current!;
    const kept = keptScroll(key);
    if (kept !== undefined) {
      box.scrollTop = kept;
      return;
    }
    box.scrollTop = 0;
    const first = box.querySelector("[data-change]");
    if (first !== null) {
      const top = first.getBoundingClientRect().top - box.getBoundingClientRect().top;
      box.scrollTop = top - box.clientHeight / 3;
    }
  }, [key, wide]);
}

function Title({ file }: { file: GitFileChange }) {
  return (
    <>
      <b class="max-w-full shrink-0 truncate">{baseName(file.newFilePath)}</b>
      {file.additions !== null && file.deletions !== null && (
        <span class="shrink-0">
          <span class="text-git-added">+{file.additions}</span>{" "}
          <span class="text-git-deleted">−{file.deletions}</span>
        </span>
      )}
      <span class="min-w-0 truncate text-muted">
        {rangeLabel(file)} · {file.newFilePath}
      </span>
    </>
  );
}

function emptyMessage(file: GitFileChange | null, diff: string) {
  if (file === null) {
    return window.l10n.previewNoFile;
  }
  if (/^Binary files /m.test(diff)) {
    return window.l10n.diffBinary;
  }
  return preferences.diffIgnoreSpace.value ? window.l10n.diffOnlySpace : window.l10n.diffEmpty;
}

const Divider = () => <span class="mx-1 h-4 border-l border-line-soft" />;

export function DiffPane({ tab }: { tab: DiffTab }) {
  const { key, file, diff } = tab;
  const scroller = useRef<HTMLDivElement>(null);
  const path = file?.newFilePath ?? "";
  const rows = useMemo(() => parseDiff(diff), [diff]);
  const colours = useMemo(() => highlightRows(path, rows), [path, rows]);
  const wide = useWide(scroller);
  const jump = useJump(scroller, "[data-change]");
  const layout = preferences.diffLayout.value;
  const collapse = preferences.diffCollapse.value;
  const ignoreSpace = preferences.diffIgnoreSpace.value;
  const split = layout === "split" || (layout === "auto" && wide);
  const { previous, next } = neighbours();
  useFirstChange(scroller, key, wide);

  return (
    <PreviewPane
      title={file === null ? null : <Title file={file} />}
      detail={path}
      scroller={scroller}
      tools={
        file !== null && (
          <>
            <IconButton
              title={`${window.l10n.previousFile} (Alt+↑)`}
              disabled={previous === undefined}
              onClick={() => stepFile(-1)}
            >
              <LineIcon name="left" />
            </IconButton>
            <IconButton
              title={`${window.l10n.nextFile} (Alt+↓)`}
              disabled={next === undefined}
              onClick={() => stepFile(1)}
            >
              <LineIcon name="right" />
            </IconButton>
            <IconButton
              title={`${window.l10n.diffPrevious} (Shift+F7)`}
              onClick={() => jump(-1)}
            >
              <LineIcon name="up" />
            </IconButton>
            <IconButton
              title={`${window.l10n.diffNext} (F7)`}
              onClick={() => jump(1)}
            >
              <LineIcon name="down" />
            </IconButton>
            <Divider />
            <IconButton
              title={split ? window.l10n.diffInline : window.l10n.diffSideBySide}
              onClick={() => savePreferences({ diffLayout: split ? "inline" : "split" })}
            >
              <LineIcon name={split ? "inline" : "split"} />
            </IconButton>
            <IconButton
              title={window.l10n.diffCollapse}
              pressed={collapse}
              onClick={() => savePreferences({ diffCollapse: !collapse })}
            >
              <LineIcon name="collapse" />
            </IconButton>
            <IconButton
              title={window.l10n.diffIgnoreSpace}
              pressed={ignoreSpace}
              onClick={() => savePreferences({ diffIgnoreSpace: !ignoreSpace })}
            >
              <LineIcon name="space" />
            </IconButton>
            <Divider />
            {canOpenFile(file) && (
              <IconButton title={window.l10n.openFile} onClick={() => openInEditor(path)}>
                <LineIcon name="open" />
              </IconButton>
            )}
            {canChooseTool() && (
              <IconButton
                title={window.l10n.openOther}
                onClick={(event) => openMenuBelow(event, "open-with", otherTools(file, true))}
              >
                <LineIcon name="more" />
              </IconButton>
            )}
          </>
        )
      }
    >
      {rows.length > 0 ? (
        <DiffTable key={key} rows={rows} colours={colours} shape={split ? "split" : "inline"} collapse={collapse} />
      ) : (
        <p class="p-8 text-center text-muted">{emptyMessage(file, diff)}</p>
      )}
    </PreviewPane>
  );
}
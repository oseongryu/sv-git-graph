import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";

import { baseName } from "@/webview/components/preview/labels";
import { PreviewPane, useJump } from "@/webview/components/preview/PreviewPane";
import { Button } from "@/webview/components/ui/Button";
import { IconButton } from "@/webview/components/ui/IconButton";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { Loading } from "@/webview/components/ui/Loading";
import { readConflict, saveConflict } from "@/webview/lib/conflicts";
import { conflictBusy, selectedRepo } from "@/webview/lib/stores";
import type { ConflictTab } from "@/webview/lib/tabs";
import { keptScroll, pinTab } from "@/webview/lib/tabs";
import type { ConflictBlock } from "@/webview/utils/conflictText";
import { parseConflicts } from "@/webview/utils/conflictText";

const CODE_CLASS = "px-4 font-mono leading-5 whitespace-pre-wrap wrap-anywhere select-text";
const LENS_CLASS = "cursor-pointer hover:text-fg hover:underline";

type Results = Record<number, string | undefined>;

/** 저장하지 않고 닫은 파일의 진행분. 다시 열었을 때 내용이 그대로면 이어서 쓴다. */
const drafts = new Map<string, { content: string; results: Results }>();

function Label({ name, detail, class: colour }: { name: string; detail: string; class: string }) {
  return (
    <div class={`px-4 font-mono leading-5 ${colour}`}>
      {detail} <span class="opacity-70">({name})</span>
    </div>
  );
}

function Block({
  block,
  result,
  onChange
}: {
  block: ConflictBlock;
  result: string | undefined;
  onChange: (result: string | undefined) => void;
}) {
  const [editing, setEditing] = useState(false);

  if (result !== undefined) {
    return (
      <div class="my-1 border-l-2 border-git-added">
        <div class="flex gap-3 px-4 text-xs text-muted">
          <button type="button" class={LENS_CLASS} onClick={() => setEditing(!editing)}>
            {window.l10n.conflictEdit}
          </button>
          <button
            type="button"
            class={LENS_CLASS}
            onClick={() => {
              setEditing(false);
              onChange(undefined);
            }}
          >
            {window.l10n.conflictUndo}
          </button>
        </div>
        {editing ? (
          <textarea
            class="block w-full resize-y bg-input px-4 font-mono leading-5 text-input-fg outline-1 outline-line focus:outline-focus"
            rows={Math.min(result.split("\n").length + 1, 30)}
            value={result.replaceAll("\r\n", "\n")}
            onInput={(event) => {
              const text = event.currentTarget.value;
              const crlf = (block.current + block.incoming).includes("\r\n");
              onChange(crlf ? text.replaceAll("\n", "\r\n") : text);
            }}
          />
        ) : (
          <div class={`${CODE_CLASS} bg-diff-add`}>{result}</div>
        )}
      </div>
    );
  }

  return (
    <div class="my-1" data-conflict>
      <div class="flex gap-2 px-4 text-xs text-muted">
        <button type="button" class={LENS_CLASS} onClick={() => onChange(block.current)}>
          {window.l10n.conflictAcceptCurrent}
        </button>
        |
        <button type="button" class={LENS_CLASS} onClick={() => onChange(block.incoming)}>
          {window.l10n.conflictAcceptIncoming}
        </button>
        |
        <button
          type="button"
          class={LENS_CLASS}
          onClick={() => onChange(block.current + block.incoming)}
        >
          {window.l10n.conflictAcceptBoth}
        </button>
      </div>
      <Label
        name={window.l10n.conflictCurrentLabel}
        detail={block.currentLabel}
        class="bg-merge-current-head"
      />
      <div class={`${CODE_CLASS} bg-merge-current`}>{block.current}</div>
      <div class={`${CODE_CLASS} bg-merge-incoming`}>{block.incoming}</div>
      <Label
        name={window.l10n.conflictIncomingLabel}
        detail={block.incomingLabel}
        class="bg-merge-incoming-head"
      />
    </div>
  );
}

export function ConflictEditor({ tab: { key, file } }: { tab: ConflictTab }) {
  const [content, setContent] = useState<string | null | undefined>(undefined);
  const [results, setResults] = useState<Results>({});
  const scroller = useRef<HTMLDivElement>(null);
  const jump = useJump(scroller, "[data-conflict]");
  const draftKey = `${selectedRepo.value}:${file.path}`;
  const parts = useMemo(() => (content ? parseConflicts(content) : null), [content]);

  useEffect(() => {
    let stale = false;
    void readConflict(file.path).then((text) => {
      if (!stale) {
        const draft = drafts.get(draftKey);
        setResults(draft !== undefined && draft.content === text ? draft.results : {});
        setContent(text);
      }
    });
    return () => {
      stale = true;
    };
  }, [file.path]);

  useLayoutEffect(() => {
    scroller.current!.scrollTop = keptScroll(key) ?? 0;
  }, [content]);

  const change = (index: number, result: string | undefined) => {
    const next = { ...results, [index]: result };
    setResults(next);
    drafts.set(draftKey, { content: content ?? "", results: next });
    pinTab(key);
  };

  const remaining =
    parts?.filter((part, index) => part.kind === "conflict" && results[index] === undefined)
      .length ?? 0;

  const save = () => {
    if (parts !== null && remaining === 0) {
      void saveConflict(
        file.path,
        parts.map((part, index) => (part.kind === "text" ? part.text : results[index])).join("")
      );
    }
  };

  return (
    <PreviewPane
      title={
        <>
          <b class="max-w-full shrink-0 truncate">{baseName(file.path)}</b>
          <span class="min-w-0 truncate text-muted">{file.path}</span>
        </>
      }
      detail={file.path}
      scroller={scroller}
      tools={
        <>
          {parts !== null && (
            <>
              <span class="text-muted">
                {window.l10n.conflictRemaining.replace("{0}", String(remaining))}
              </span>
              <IconButton
                title={`${window.l10n.conflictPrevious} (Shift+F7)`}
                disabled={remaining === 0}
                onClick={() => jump(-1)}
              >
                <LineIcon name="up" />
              </IconButton>
              <IconButton
                title={`${window.l10n.conflictNext} (F7)`}
                disabled={remaining === 0}
                onClick={() => jump(1)}
              >
                <LineIcon name="down" />
              </IconButton>
              <Button
                variant="primary"
                disabled={remaining > 0 || conflictBusy.value}
                onClick={save}
              >
                {window.l10n.conflictSave}
              </Button>
            </>
          )}
        </>
      }
    >
      {content === undefined ? (
        <Loading class="h-full" />
      ) : parts === null ? (
        <p class="p-8 text-center text-muted">{window.l10n.conflictUnreadable}</p>
      ) : (
        parts.map((part, index) =>
          part.kind === "text" ? (
            <div key={index} class={CODE_CLASS}>
              {part.text}
            </div>
          ) : (
            <Block
              key={index}
              block={part}
              result={results[index]}
              onChange={(result) => change(index, result)}
            />
          )
        )
      )}
    </PreviewPane>
  );
}
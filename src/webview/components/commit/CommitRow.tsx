import type { GitCommitNode, GitRef } from "@/backend/types";
import { abbrevCommit } from "@/backend/utils/string";
import { RefLabel } from "@/webview/components/commit/RefLabel";
import { Highlight } from "@/webview/components/find/Highlight";
import { UNCOMMITTED_CHANGES } from "@/webview/constants";
import { openContextMenu } from "@/webview/lib/actions";
import { visibleColumns } from "@/webview/lib/columns";
import { findCurrent, findMatchSet } from "@/webview/lib/find";
import type { CommitMessages } from "@/webview/lib/menus";
import { commitMenu, commitMenuSource } from "@/webview/lib/menus";
import { splitRemote } from "@/webview/lib/remotes";
import { activeSource, uncommittedChanges } from "@/webview/lib/stores";
import { getCommitDate } from "@/webview/utils/date";
import { format } from "@/webview/utils/format";

type CommitRowProps = {
  commit: GitCommitNode;
  isHead: boolean;
  headBranch: string | null;
  /** Commit messages by hash, so the menu can name the parents of a merge. */
  messages: CommitMessages;
  /** Colour of the graph branch this commit sits on. */
  colour: string | undefined;
  /** The details view of this commit is open. */
  expanded: boolean;
  onSelect: (compare: boolean) => void;
};

const CELL_CLASS = "h-6 overflow-hidden text-ellipsis whitespace-nowrap px-1 leading-6";

function isActiveRef(gitRef: GitRef, headBranch: string | null) {
  return gitRef.type === "head" && gitRef.name === headBranch;
}

/** The checked out branch is shown first, the remaining refs keep their order. */
function orderRefs(refs: Array<GitRef>, headBranch: string | null) {
  return refs.toSorted(
    (a, b) => Number(isActiveRef(b, headBranch)) - Number(isActiveRef(a, headBranch))
  );
}

type LabelGroup = { gitRef: GitRef; remotes: Array<GitRef> };

/** 같은 커밋에 있는 `main` 과 `origin/main` 은 라벨 하나로 묶는다. */
function groupRefs(refs: Array<GitRef>): Array<LabelGroup> {
  const locals = new Set(refs.filter((ref) => ref.type === "head").map((ref) => ref.name));
  const localOf = (ref: GitRef) => {
    const name = ref.type === "remote" ? splitRemote(ref.name)?.branchName : undefined;
    return name !== undefined && locals.has(name) ? name : null;
  };
  return refs
    .filter((ref) => localOf(ref) === null)
    .map((gitRef) => ({
      gitRef,
      remotes: gitRef.type === "head" ? refs.filter((ref) => localOf(ref) === gitRef.name) : []
    }));
}

/** One background per state. Two unprefixed `bg-*` classes would race on CSS order. */
function rowBackground(isHead: boolean, expanded: boolean, menuOpen: boolean, found: boolean) {
  if (found) {
    return "bg-find-current";
  }
  if (expanded) {
    return "bg-row-selected hover:bg-row-selected-hover";
  }
  if (menuOpen) {
    return "bg-row-hover";
  }
  if (isHead) {
    return "bg-row-head hover:bg-row-hover";
  }
  return "hover:bg-row-hover";
}

export function CommitRow({
  commit,
  isHead,
  headBranch,
  messages,
  colour,
  expanded,
  onSelect
}: CommitRowProps) {
  const uncommitted = commit.hash === UNCOMMITTED_CHANGES;
  const message = uncommitted
    ? format(window.l10n.uncommittedChanges, uncommittedChanges.value)
    : commit.message;
  const date = getCommitDate(commit.date);
  const source = commitMenuSource(commit.hash);
  const menuOpen = activeSource.value === source;
  const refs = groupRefs(orderRefs(commit.refs, headBranch));
  const muted = commit.parentHashes.length > 1 && !isHead;
  const columns = visibleColumns.value;
  const found = findCurrent.value === commit.hash && findMatchSet.value.has(commit.hash);

  return (
    <tr
      data-hash={commit.hash}
      class={`scroll-mt-8 cursor-pointer ${rowBackground(isHead, expanded, menuOpen, found)}`}
      style={colour === undefined ? undefined : `--color-graph: ${colour}`}
      onClick={(event) => onSelect(event.ctrlKey || event.metaKey)}
      onContextMenu={(event) => openContextMenu(event, source, commitMenu(commit, messages))}
    >
      <td class={CELL_CLASS} />
      <td class={`${CELL_CLASS} w-full max-w-0 pl-2.5 ${isHead ? "shadow-head" : ""}`}>
        <div class="flex min-w-0 items-center">
          {isHead && (
            <span class="mr-1.25 size-1.5 shrink-0 box-content rounded-full border-2 border-graph" />
          )}
          {refs.length > 0 && (
            <span class="flex min-w-0 max-w-[calc(100%-4rem)] shrink-0 overflow-hidden">
              {refs.map(({ gitRef, remotes }) => (
                <RefLabel
                  key={`${gitRef.type}-${gitRef.name}`}
                  gitRef={gitRef}
                  remotes={remotes}
                  active={isActiveRef(gitRef, headBranch)}
                />
              ))}
            </span>
          )}
          <span
            class={`min-w-0 flex-1 truncate ${muted ? "opacity-60" : ""}`}
            title={typeof message === "string" ? message : message.join("")}
          >
            {uncommitted ? (
              <b>{message}</b>
            ) : isHead ? (
              <b>
                <Highlight text={commit.message} />
              </b>
            ) : (
              <Highlight text={commit.message} />
            )}
          </span>
        </div>
      </td>
      {columns.includes(2) && (
        <td class={CELL_CLASS} title={date.title}>
          {date.value}
        </td>
      )}
      {columns.includes(3) && (
        <td class={`${CELL_CLASS} max-w-31`} title={`${commit.author} <${commit.email}>`}>
          <Highlight text={commit.author} />
        </td>
      )}
      {columns.includes(4) && (
        <td class={`${CELL_CLASS} font-mono`} title={commit.hash}>
          <Highlight text={abbrevCommit(commit.hash)} />
        </td>
      )}
    </tr>
  );
}
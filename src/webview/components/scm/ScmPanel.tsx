import { useEffect, useRef } from "preact/hooks";

import { ChangeSection, ConflictSection } from "@/webview/components/scm/ScmFiles";
import { Button } from "@/webview/components/ui/Button";
import { IconButton } from "@/webview/components/ui/IconButton";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { Splitter } from "@/webview/components/ui/Splitter";
import { TOOLBAR_HEIGHT } from "@/webview/constants";
import { openMenuBelow } from "@/webview/lib/actions";
import { uncommittedMenu } from "@/webview/lib/menus";
import { preferences, savePreferences } from "@/webview/lib/preferences";
import {
  amend,
  canCommit,
  commit,
  commitMessage,
  commitsAll,
  committing,
  messageMissing,
  setCommitMessage,
  stagedFiles,
  unstagedFiles
} from "@/webview/lib/scm";
import { scmWidth, setScmWidth, toggleScm, windowWidth } from "@/webview/lib/scm-panel";
import {
  commitHead,
  conflicts,
  headBranch,
  remoteList,
  selectedRepo,
  working
} from "@/webview/lib/stores";
import { keyLabel } from "@/webview/utils/keys";

const MENU_SOURCE = "scm-menu";

function Header() {
  const asList = preferences.fileList.value;
  return (
    <header
      class="flex shrink-0 items-center gap-0.5 border-b border-line pr-1.5 pl-3"
      style={`height: ${TOOLBAR_HEIGHT}px`}
    >
      <b class="flex-1 truncate">{window.l10n.scm}</b>
      <IconButton
        title={asList ? window.l10n.fileTreeView : window.l10n.fileListView}
        onClick={() => savePreferences({ fileList: !asList })}
      >
        <LineIcon name={asList ? "tree" : "list"} />
      </IconButton>
      <IconButton
        title={window.l10n.more}
        onClick={(event) => openMenuBelow(event, MENU_SOURCE, uncommittedMenu(MENU_SOURCE))}
      >
        <LineIcon name="more" />
      </IconButton>
      <IconButton title={keyLabel(`${window.l10n.scmHide} (Ctrl+B)`)} onClick={toggleScm}>
        <LineIcon name="close" />
      </IconButton>
    </header>
  );
}

function CommitButton() {
  const files = commitsAll.value ? unstagedFiles.value : stagedFiles.value;
  const label = commitsAll.value ? window.l10n.commitAll : window.l10n.commitStaged;
  const canAmend = commitHead.value !== null && conflicts.value === null && !committing.value;

  return (
    <div class="flex gap-px">
      <Button
        variant="primary"
        class="min-w-0 flex-1 rounded-r-none py-1"
        disabled={!canCommit.value}
        title={commitsAll.value ? window.l10n.commitAllHint : undefined}
        onClick={() => void commit()}
      >
        <LineIcon name="check" />
        <span class="truncate">
          {committing.value ? window.l10n.committing : label.replace("{0}", String(files.length))}
        </span>
      </Button>
      <Button
        variant="primary"
        class="rounded-l-none px-1 py-1"
        title={window.l10n.commitMore}
        aria-label={window.l10n.commitMore}
        disabled={!canAmend && !canCommit.value}
        onClick={(event) =>
          openMenuBelow(event, "commit-menu", [
            ...(remoteList.value.length > 0 && headBranch.value !== null && canCommit.value
              ? [{ title: window.l10n.commitAndPush, onClick: () => void commit({ push: true }) }]
              : []),
            ...(canAmend ? [{ title: `${window.l10n.amend}…`, onClick: () => void amend() }] : [])
          ])
        }
      >
        <LineIcon name="down" />
      </Button>
    </div>
  );
}

function CommitForm() {
  const branch = headBranch.value;
  const missing = messageMissing.value;
  const placeholder =
    branch === null
      ? window.l10n.messagePlaceholder
      : window.l10n.messagePlaceholderBranch.replace("{0}", branch);

  return (
    <div class="flex shrink-0 flex-col gap-1.5 px-2.5 py-2">
      <textarea
        data-commit-message
        rows={1}
        spellcheck={false}
        readOnly={committing.value}
        aria-label={window.l10n.commitMessage}
        aria-invalid={missing}
        placeholder={placeholder}
        class={`field-sizing-content max-h-60 min-h-7 w-full resize-none rounded-sm bg-input px-2 py-1 leading-5 text-input-fg outline-1 placeholder:text-muted focus:outline-focus ${
          missing ? "outline-git-deleted" : "outline-line"
        }`}
        value={commitMessage.value}
        onInput={(event) => setCommitMessage(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.isComposing) {
            event.preventDefault();
            void commit();
          }
        }}
      />
      {missing && <p class="text-xs text-git-deleted">{window.l10n.messageMissing}</p>}
      <CommitButton />
      {conflicts.value !== null && <p class="text-xs text-muted">{window.l10n.commitBlocked}</p>}
    </div>
  );
}

/** 화살표로 줄 사이를 옮긴다. */
function stepRow(event: KeyboardEvent & { currentTarget: HTMLElement }) {
  const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
  if (step === 0 || event.ctrlKey || event.altKey || event.metaKey) {
    return;
  }
  event.preventDefault();
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-scm-row]")];
  const row = (event.target as HTMLElement)
    .closest("li, section")
    ?.querySelector<HTMLElement>("[data-scm-row]");
  rows[rows.indexOf(row!) + step]?.focus();
}

/** 그래프 왼쪽에서 변경 파일을 고르고 커밋한다. */
export function ScmPanel() {
  const panel = useRef<HTMLElement>(null);
  const staged = stagedFiles.value;
  const unstaged = unstagedFiles.value;
  const conflicted = conflicts.value?.files ?? [];
  const empty = staged.length + unstaged.length + conflicted.length === 0;

  useEffect(() => {
    messageMissing.value = false;
  }, [selectedRepo.value]);

  return (
    <aside
      ref={panel}
      data-scm
      aria-label={window.l10n.scm}
      class="relative flex shrink-0 flex-col border-r border-line bg-tabs text-ui"
      style={`width: ${scmWidth(windowWidth.value)}px`}
    >
      <Header />
      <CommitForm />
      <div class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-2" onKeyDown={stepRow}>
        {conflicted.length > 0 && <ConflictSection files={conflicted} />}
        {staged.length > 0 && <ChangeSection files={staged} staged />}
        {unstaged.length > 0 && <ChangeSection files={unstaged} staged={false} />}
        {working.value !== null && empty && (
          <p class="px-3 py-1 text-muted">{window.l10n.noChanges}</p>
        )}
      </div>
      <Splitter
        axis="x"
        edge="right"
        onMove={(x) => setScmWidth(x - panel.current!.getBoundingClientRect().left)}
        onEnd={() => savePreferences({ scmWidth: preferences.scmWidth.value })}
      />
    </aside>
  );
}
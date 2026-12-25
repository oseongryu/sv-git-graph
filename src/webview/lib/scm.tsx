import { computed, signal } from "@preact/signals";

import type { FileTarget } from "@/backend/actions/stage";
import { commitStaged, discardFiles, stageFiles, unstageFiles } from "@/backend/actions/stage";
import { Git } from "@/backend/git";
import { loadWorking } from "@/backend/queries/loadWorking";
import type { GitFileChange, GitWorking } from "@/backend/types";
import { vscode } from "@/host/local";
import { openErrorDialog, openFormDialog, refresh } from "@/webview/lib/actions";
import { pushCurrentBranch } from "@/webview/lib/menus";
import {
  commitHead,
  commitList,
  conflicts,
  repoStates,
  selectedRepo,
  tracking,
  working
} from "@/webview/lib/stores";
import { syncStageTabs } from "@/webview/lib/tabs";

const SAVE_DELAY_MS = 500;
const SHOWN_NAMES = 10;

export const committing = signal(false);
/** 메시지 없이 커밋을 눌렀다 */
export const messageMissing = signal(false);

const NO_FILES: Array<GitFileChange> = [];

export const stagedFiles = computed(() => working.value?.staged ?? NO_FILES);
export const unstagedFiles = computed(() => working.value?.unstaged ?? NO_FILES);

export const commitMessage = computed(
  () => repoStates.value[selectedRepo.value ?? ""]?.commitMessage ?? ""
);

/** 스테이지한 것이 없으면 모든 변경을 커밋한다 */
export const commitsAll = computed(() => stagedFiles.value.length === 0);

export const canCommit = computed(
  () =>
    !committing.value &&
    conflicts.value === null &&
    stagedFiles.value.length + unstagedFiles.value.length > 0
);

const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function setCommitMessage(message: string, repo = selectedRepo.value) {
  if (repo === undefined) {
    return;
  }
  messageMissing.value = false;
  const state = { columnWidths: null, ...repoStates.value[repo], commitMessage: message };
  repoStates.value = { ...repoStates.value, [repo]: state };
  clearTimeout(saveTimers.get(repo));
  saveTimers.set(
    repo,
    setTimeout(
      () => vscode.postMessage({ command: "saveRepoState", repo, state: repoStates.value[repo]! }),
      SAVE_DELAY_MS
    )
  );
}

export function receiveWorking(next: GitWorking) {
  working.value = next;
  syncStageTabs(next);
}

let queue: Promise<unknown> = Promise.resolve();

/** 앞의 작업이 끝난 뒤에 돈다. git 은 스테이지를 한 번에 하나만 고칠 수 있다. */
function run(failure: string, work: (git: Git) => Promise<void>): Promise<boolean> {
  const repo = selectedRepo.value;
  if (repo === undefined) {
    return Promise.resolve(false);
  }
  const git = new Git(repo);
  const result = queue.then(async () => {
    let done = true;
    try {
      await work(git);
    } catch (error) {
      done = false;
      openErrorDialog(failure, error instanceof Error ? error.message : String(error));
    }
    const next = await loadWorking(git).catch(() => null);
    if (next !== null && repo === selectedRepo.value) {
      receiveWorking(next);
    }
    return done;
  });
  queue = result;
  return result;
}

const hasHead = () => commitHead.value !== null;

/** 충돌한 파일은 풀기 전에 스테이지하면 푼 것으로 쳐서 뺀다. */
const everyFile = (files: Array<GitFileChange>): FileTarget =>
  conflicts.value === null && hasHead() ? "all" : files;

/** 누른 뒤 차례를 기다리는 동안 목록에서 빠진 파일은 건너뛴다. */
function listed(files: Array<GitFileChange>, list: Array<GitFileChange>) {
  const paths = new Set(files.map(({ newFilePath }) => newFilePath));
  return list.filter(({ newFilePath }) => paths.has(newFilePath));
}

const pick = (files: FileTarget, list: Array<GitFileChange>): FileTarget =>
  files === "all" ? files : listed(files, list);

export const stage = (files: FileTarget) =>
  run(window.l10n.unableToStage, (git) => stageFiles(git, pick(files, unstagedFiles.value)));

export const unstage = (files: FileTarget) =>
  run(window.l10n.unableToUnstage, (git) =>
    unstageFiles(git, pick(files, stagedFiles.value), hasHead())
  );

export const stageAll = () => stage(everyFile(unstagedFiles.value));
export const unstageAll = () => unstage(everyFile(stagedFiles.value));

export function discard(files: Array<GitFileChange>) {
  if (files.length === 0) {
    return;
  }
  const removed = files.filter(({ untracked }) => untracked).length;
  const rest = files.length - SHOWN_NAMES;
  openFormDialog({
    message: (
      <>
        <b>{window.l10n.dialogDiscard.replace("{0}", String(files.length))}</b>
        <span class="mt-2 block max-h-60 overflow-y-auto text-left wrap-anywhere">
          {files.slice(0, SHOWN_NAMES).map(({ newFilePath, untracked }) => (
            <span key={newFilePath} class="block">
              {newFilePath}
              {untracked && <span class="ml-2 text-git-deleted">{window.l10n.discardRemoves}</span>}
            </span>
          ))}
          {rest > 0 && window.l10n.discardMore.replace("{0}", String(rest))}
        </span>
        <span class="mt-2 block">
          {removed > 0 ? window.l10n.discardWarningRemove : window.l10n.discardWarning}
        </span>
      </>
    ),
    inputs: [],
    action: window.l10n.discard,
    source: null,
    onSubmit: () =>
      void run(window.l10n.unableToDiscard, (git) =>
        discardFiles(git, listed(files, unstagedFiles.value))
      ).then(refresh)
  });
}

export function focusMessage() {
  document.querySelector<HTMLElement>("[data-commit-message]")?.focus();
}

type CommitOptions = { amend?: boolean; addAll?: boolean; push?: boolean };

async function commitNow({ amend = false, addAll = false, push = false }: CommitOptions) {
  const repo = selectedRepo.value;
  const message = commitMessage.value.trim();
  const target = everyFile(unstagedFiles.value);
  committing.value = true;
  const done = await run(window.l10n.unableToCommit, async (git) => {
    if (addAll) {
      await stageFiles(git, target);
    }
    await commitStaged(git, message, amend);
    setCommitMessage("", repo);
  });
  committing.value = false;
  refresh();
  if (done && push && repo === selectedRepo.value) {
    pushCurrentBranch();
  }
}

/** 방금 누른 스테이지가 반영된 뒤에 무엇을 커밋할지 정한다. */
export async function commit({ push = false } = {}) {
  await queue;
  if (!canCommit.value) {
    return;
  }
  if (commitMessage.value.trim() === "") {
    messageMissing.value = true;
    focusMessage();
    return;
  }
  await commitNow({ addAll: commitsAll.value, push });
}

/** 스테이지한 변경과 적어 둔 메시지를 지난 커밋에 합친다. */
export async function amend() {
  await queue;
  const last = commitList.value?.find(({ hash }) => hash === commitHead.value);
  const pushed =
    tracking.value?.ahead === 0 || last?.refs.some(({ type }) => type === "remote") === true;
  const message = commitMessage.value.trim();
  const left = commitsAll.value ? unstagedFiles.value.length : 0;
  openFormDialog({
    message: (
      <>
        <b>{window.l10n.dialogAmend}</b>
        <span class="mt-2 block wrap-anywhere">{last?.message}</span>
        <span class="mt-2 block">
          {stagedFiles.value.length > 0 &&
            `${window.l10n.amendFiles.replace("{0}", String(stagedFiles.value.length))} `}
          {message === "" ? window.l10n.amendKeepMessage : window.l10n.amendNewMessage}
        </span>
        {pushed && <span class="mt-2 block text-git-deleted">{window.l10n.amendPushed}</span>}
      </>
    ),
    inputs:
      left === 0
        ? []
        : [
            {
              kind: "checkbox",
              label: window.l10n.amendAll.replace("{0}", String(left)),
              value: true
            }
          ],
    action: window.l10n.amend,
    source: null,
    onSubmit: ([addAll]) => void commitNow({ amend: true, addAll: addAll === true })
  });
}
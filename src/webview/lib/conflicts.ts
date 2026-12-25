import {
  abortOperation,
  finishOperation,
  loadConflicts,
  markResolved,
  skipOperation,
  takeSide
} from "@/backend/actions/conflict";
import { Git } from "@/backend/git";
import type { ConflictFile, ConflictSide } from "@/backend/types";
import { host } from "@/host/transport";
import { openErrorDialog, openFormDialog, refresh } from "@/webview/lib/actions";
import { conflictBusy, conflicts, selectedRepo } from "@/webview/lib/stores";
import { closeTab, closeTabs, conflictKey } from "@/webview/lib/tabs";

export async function refreshConflicts(): Promise<void> {
  const repo = selectedRepo.value;
  if (repo === undefined) {
    return;
  }
  const state = await loadConflicts(new Git(repo)).catch(() => null);
  if (repo === selectedRepo.value) {
    const paths = new Set(state?.files.map(({ path }) => path));
    conflicts.value = state;
    closeTabs((tab) => tab.kind === "conflict" && !paths.has(tab.file.path));
  }
}

async function run(work: (git: Git, repo: string) => Promise<void>): Promise<boolean> {
  const repo = selectedRepo.value;
  if (repo === undefined || conflictBusy.value) {
    return false;
  }

  conflictBusy.value = true;
  try {
    await work(new Git(repo), repo);
    return true;
  } catch (error) {
    openErrorDialog(
      window.l10n.conflictFailed,
      error instanceof Error ? error.message : String(error)
    );
    return false;
  } finally {
    conflictBusy.value = false;
    await refreshConflicts();
    refresh();
  }
}

export function useSide(files: ConflictFile[], side: ConflictSide) {
  return run(async (git) => {
    for (const file of files) {
      await takeSide(git, file, side);
    }
  });
}

export function finish() {
  const operation = conflicts.value?.operation;
  if (operation) {
    void run((git) => finishOperation(git, operation));
  }
}

export function skip() {
  const operation = conflicts.value?.operation;
  if (operation) {
    void run((git) => skipOperation(git, operation));
  }
}

export function abort() {
  const operation = conflicts.value?.operation;
  if (!operation) {
    return;
  }
  openFormDialog({
    message: window.l10n.conflictAbortConfirm,
    inputs: [],
    action: window.l10n.conflictAbort,
    source: null,
    onSubmit: () => void run((git) => abortOperation(git, operation))
  });
}

export function readConflict(path: string): Promise<string | null> {
  const repo = selectedRepo.value;
  return repo === undefined
    ? Promise.resolve(null)
    : host.call("readConflict", { repo, path }).catch(() => null);
}

export async function saveConflict(path: string, content: string) {
  await run(async (git, repo) => {
    await host.call("writeConflict", { repo, path, content });
    await markResolved(git, path);
    closeTab(conflictKey(path));
  });
}
import type { ActionResponse } from "@/backend/types";
import type { LocalizedStrings } from "@/host/l10n";
import { closeDialog, openErrorDialog, refresh } from "@/webview/lib/actions";
import { refreshConflicts } from "@/webview/lib/conflicts";
import { conflicts, dialog } from "@/webview/lib/stores";

const ERROR_KEY: Record<ActionResponse["command"], keyof LocalizedStrings> = {
  addTag: "unableToAddTag",
  checkoutBranch: "unableToCheckoutBranch",
  checkoutCommit: "unableToCheckoutCommit",
  cherrypickCommit: "unableToCherryPick",
  cleanUntracked: "unableToClean",
  createBranch: "unableToCreateBranch",
  deleteBranch: "unableToDeleteBranch",
  deleteRemoteBranch: "unableToDeleteBranch",
  deleteTag: "unableToDeleteTag",
  dropCommit: "unableToDrop",
  fetch: "unableToFetch",
  fetchIntoBranch: "unableToFetch",
  merge: "unableToMerge",
  pullBranch: "unableToPull",
  pushBranch: "unableToPush",
  pushTag: "unableToPushTag",
  rebase: "unableToRebase",
  renameBranch: "unableToRenameBranch",
  resetToCommit: "unableToReset",
  resetUncommitted: "unableToReset",
  revertCommit: "unableToRevert",
  stashApply: "unableToStashApply",
  stashBranch: "unableToCreateBranch",
  stashDrop: "unableToStashDrop",
  stashPush: "unableToStash"
};

/** Every git command answers the same way, so one handler serves them all. */
export async function handleActionResult({ status, command }: ActionResponse) {
  const before = conflicts.value;
  if (status !== null) {
    await refreshConflicts();
  }
  if (dialog.value?.kind === "running") {
    closeDialog();
  }
  refresh();
  const stoppedOnConflict = before === null && conflicts.value !== null;
  if (status !== null && !stoppedOnConflict) {
    openErrorDialog(window.l10n[ERROR_KEY[command]], status);
  }
}
import { batch } from "@preact/signals";

import { settings } from "@/host/settings";
import type { ResponseMessage } from "@/types";
import { syncDetails } from "@/webview/lib/actions";
import { refreshConflicts } from "@/webview/lib/conflicts";
import { receiveWorking } from "@/webview/lib/scm";
import {
  commitHead,
  commitList,
  conflicts,
  loadedCommits,
  maxCommits,
  moreCommitsAvailable,
  selectedBranches,
  selectedRepo,
  tracking,
  uncommittedChanges
} from "@/webview/lib/stores";

type LoadCommitsMessage = Extract<ResponseMessage, { command: "loadCommits" }>;

export function handleLoadCommits(msg: LoadCommitsMessage) {
  const current =
    msg.repo === selectedRepo.value &&
    msg.maxCommits === maxCommits.value &&
    msg.branches.join("\n") === selectedBranches.value?.join("\n");
  if (!current) {
    return;
  }

  batch(() => {
    commitList.value = msg.commits;
    commitHead.value = msg.head;
    loadedCommits.value = msg.maxCommits;
    moreCommitsAvailable.value = msg.moreCommitsAvailable;
    uncommittedChanges.value = msg.uncommittedChanges;
    tracking.value = msg.tracking;
    receiveWorking(msg.working);
    syncDetails();
  });
  const clean =
    settings.showUncommittedChanges &&
    msg.uncommittedChanges === 0 &&
    msg.commits.some((commit) => commit.hash === msg.head);
  if (!clean || conflicts.value !== null) {
    void refreshConflicts();
  }
}
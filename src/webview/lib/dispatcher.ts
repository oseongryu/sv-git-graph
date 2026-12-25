import type { ResponseMessage } from "@/types";

import { handleActionResult } from "./handler/action-result";
import { handleLoadBranches } from "./handler/load-branches";
import { handleLoadChanges } from "./handler/load-changes";
import { handleLoadCommits } from "./handler/load-commits";
import { handleTagDetails } from "./handler/tag-details";
import { handleViewDiff } from "./handler/view-diff";

type Command = ResponseMessage["command"];

type Handlers = {
  [C in Command]?: (msg: Extract<ResponseMessage, { command: C }>) => void | Promise<void>;
};

const handlers: Handlers = {
  addTag: handleActionResult,
  checkoutBranch: handleActionResult,
  checkoutCommit: handleActionResult,
  cherrypickCommit: handleActionResult,
  cleanUntracked: handleActionResult,
  createBranch: handleActionResult,
  deleteBranch: handleActionResult,
  deleteRemoteBranch: handleActionResult,
  deleteTag: handleActionResult,
  dropCommit: handleActionResult,
  fetch: handleActionResult,
  fetchIntoBranch: handleActionResult,
  merge: handleActionResult,
  pullBranch: handleActionResult,
  pushBranch: handleActionResult,
  pushTag: handleActionResult,
  rebase: handleActionResult,
  renameBranch: handleActionResult,
  resetToCommit: handleActionResult,
  resetUncommitted: handleActionResult,
  revertCommit: handleActionResult,
  stashApply: handleActionResult,
  stashBranch: handleActionResult,
  stashDrop: handleActionResult,
  stashPush: handleActionResult,
  loadBranches: handleLoadBranches,
  loadChanges: handleLoadChanges,
  loadCommits: handleLoadCommits,
  tagDetails: handleTagDetails,
  viewDiff: handleViewDiff
};

export function initDispatcher() {
  window.addEventListener("message", (e: MessageEvent<unknown>) => {
    if (!isResponseMessage(e.data)) {
      return;
    }
    dispatch(e.data);
  });
}

function isResponseMessage(message: unknown): message is ResponseMessage {
  return (
    typeof message === "object" &&
    message !== null &&
    "command" in message &&
    typeof message.command === "string"
  );
}

function dispatch(msg: ResponseMessage): void {
  const handle = handlers[msg.command] as ((m: ResponseMessage) => unknown) | undefined;

  if (handle === undefined) {
    console.warn("no handler for", msg.command);
    return;
  }

  void handle(msg);
}
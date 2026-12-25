import { batch } from "@preact/signals";

import type { ResponseMessage } from "@/types";
import { selectBranches } from "@/webview/lib/actions";
import {
  branchList,
  headBranch,
  remoteList,
  selectedBranches,
  selectedRepo
} from "@/webview/lib/stores";
import { getWebviewConfig } from "@/webview/lib/webview-config";

type LoadBranchesMessage = Extract<ResponseMessage, { command: "loadBranches" }>;

export function handleLoadBranches(msg: LoadBranchesMessage) {
  if (msg.repo !== selectedRepo.value) {
    return;
  }

  batch(() => {
    branchList.value = msg.branches;
    headBranch.value = msg.head;
    remoteList.value = msg.remotes;
  });

  const current = selectedBranches.value;
  if (current === undefined) {
    const { showCurrentBranchByDefault } = getWebviewConfig();
    selectBranches(showCurrentBranchByDefault && msg.head !== null ? [msg.head] : []);
    return;
  }
  const remaining = current.filter((name) => msg.branches.includes(name));
  if (remaining.length < current.length) {
    selectBranches(remaining);
  }
}
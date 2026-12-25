import type { ResponseMessage } from "@/types";
import {
  closeDetails,
  isOpenDetails,
  openErrorDialog,
  TAB_CHANGES
} from "@/webview/lib/actions";
import { followPreview } from "@/webview/lib/preview";
import { changes } from "@/webview/lib/stores";
import { syncWorkingTabs } from "@/webview/lib/tabs";

type LoadChangesMessage = Extract<ResponseMessage, { command: "loadChanges" }>;

export function handleLoadChanges(msg: LoadChangesMessage) {
  if (msg.key.startsWith(TAB_CHANGES)) {
    if (msg.files !== null) {
      syncWorkingTabs(msg.key.slice(TAB_CHANGES.length), msg.files, null);
    }
    return;
  }
  if (!isOpenDetails(msg.key)) {
    return;
  }
  if (msg.files === null) {
    closeDetails();
    openErrorDialog(window.l10n.unableToLoadCommitDetails);
    return;
  }
  changes.value = msg;
  followPreview();
}
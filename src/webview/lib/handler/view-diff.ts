import type { ResponseViewDiff } from "@/types";
import { openErrorDialog } from "@/webview/lib/actions";
import { receiveDiff } from "@/webview/lib/tabs";

export function handleViewDiff(msg: ResponseViewDiff) {
  if (!receiveDiff(msg)) {
    openErrorDialog(window.l10n.unableToViewDiff);
  }
}
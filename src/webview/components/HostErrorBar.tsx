import { Button } from "@/webview/components/ui/Button";
import { refresh } from "@/webview/lib/actions";
import { hostError } from "@/webview/lib/stores";

export function HostErrorBar() {
  const error = hostError.value;
  return error === null ? null : (
    <div role="alert" class="flex items-center gap-4 border-b border-line px-4 py-2">
      <span class="min-w-0 flex-1 wrap-anywhere text-git-deleted">{error}</span>
      <Button onClick={refresh}>{window.l10n.refresh}</Button>
    </div>
  );
}
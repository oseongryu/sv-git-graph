import type { ConflictOperation } from "@/backend/types";
import { Button } from "@/webview/components/ui/Button";
import { abort, finish, skip, useSide } from "@/webview/lib/conflicts";
import { conflictBusy, conflicts } from "@/webview/lib/stores";
import { openConflict } from "@/webview/lib/tabs";

function operationLabel(operation: ConflictOperation | null) {
  switch (operation) {
    case "merge":
      return window.l10n.conflictMerge;
    case "cherry-pick":
      return window.l10n.conflictCherryPick;
    case "revert":
      return window.l10n.conflictRevert;
    case "rebase":
      return window.l10n.conflictRebase;
    default:
      return window.l10n.conflictUnmerged;
  }
}

export function ConflictBar() {
  const state = conflicts.value;
  if (state === null) {
    return null;
  }

  const { operation, files } = state;
  const busy = conflictBusy.value;

  return (
    <section class="shrink-0 border-b border-line bg-editor px-4 py-2 text-ui" role="status">
      <div class="flex flex-wrap items-center gap-3">
        <b class="text-git-modified">{operationLabel(operation)}</b>
        <span class="flex-1">
          {files.length === 0
            ? window.l10n.conflictAllResolved
            : window.l10n.conflictCount.replace("{0}", String(files.length))}
        </span>
        {files.length > 0 && (
          <>
            <Button disabled={busy} onClick={() => useSide(files, "current")}>
              {window.l10n.conflictAllCurrent}
            </Button>
            <Button disabled={busy} onClick={() => useSide(files, "incoming")}>
              {window.l10n.conflictAllIncoming}
            </Button>
          </>
        )}
        {operation !== null && (
          <>
            <Button disabled={busy} onClick={abort}>
              {window.l10n.conflictAbort}
            </Button>
            {operation !== "merge" && (
              <Button disabled={busy} onClick={skip}>
                {window.l10n.conflictSkip}
              </Button>
            )}
            <Button variant="primary" disabled={busy || files.length > 0} onClick={finish}>
              {operation === "merge" ? window.l10n.conflictContinue : window.l10n.conflictProceed}
            </Button>
          </>
        )}
      </div>
      {files.length > 0 && (
        <ul class="mt-2 max-h-48 overflow-y-auto">
          {files.map((file) => {
            const both = file.current && file.incoming;
            return (
              <li key={file.path} class="flex items-center gap-2 py-0.5 hover:bg-row-hover">
                <button
                  type="button"
                  class="min-w-0 flex-1 cursor-pointer truncate text-left font-mono disabled:cursor-default"
                  title={file.path}
                  disabled={busy || !both}
                  onClick={() => openConflict(file)}
                >
                  {file.path}
                  {!both && (
                    <span class="ml-2 text-muted">
                      {file.current
                        ? window.l10n.conflictDeletedIncoming
                        : window.l10n.conflictDeletedCurrent}
                    </span>
                  )}
                </button>
                {both && (
                  <Button
                    variant="primary"
                    disabled={busy}
                    onClick={() => openConflict(file)}
                  >
                    {window.l10n.conflictOpen}
                  </Button>
                )}
                <Button disabled={busy} onClick={() => useSide([file], "current")}>
                  {window.l10n.conflictUseCurrent}
                </Button>
                <Button disabled={busy} onClick={() => useSide([file], "incoming")}>
                  {window.l10n.conflictUseIncoming}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
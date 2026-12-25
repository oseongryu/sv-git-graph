import { batch } from "@preact/signals";
import type { ComponentChildren } from "preact";

import { contextMenu, dialog } from "@/webview/lib/stores";
import type {
  ContextMenuEntry,
  ContextMenuState,
  DialogBody,
  DialogInput,
  DialogValues
} from "@/webview/types";

/**
 * Open a context menu at the pointer. The default menu of the host is
 * suppressed, because browser-based VS Code draws it on top of ours.
 */
export function openContextMenu(
  event: MouseEvent,
  source: string,
  entries: Array<ContextMenuEntry>
) {
  event.preventDefault();
  event.stopPropagation();
  contextMenu.value = { x: event.clientX, y: event.clientY, entries, source };
}

/** 누른 단추 바로 아래에 메뉴를 연다. */
export function openMenuBelow(
  event: MouseEvent & { currentTarget: HTMLElement },
  source: string,
  entries: Array<ContextMenuEntry>
) {
  const { left, bottom } = event.currentTarget.getBoundingClientRect();
  contextMenu.value = { x: left, y: bottom, entries, source };
}

let closedMenu: ContextMenuState | null = null;

/** 방금 고른 메뉴의 자리에 다음 메뉴를 연다. */
export function reopenMenu(entries: Array<ContextMenuEntry>) {
  if (closedMenu !== null) {
    contextMenu.value = { ...closedMenu, y: closedMenu.y + 1, entries };
  }
}

export function closeContextMenu() {
  closedMenu = contextMenu.value;
  contextMenu.value = null;
}

/** Open a dialog. The context menu that asked for it closes. */
function openDialog(body: DialogBody) {
  batch(() => {
    contextMenu.value = null;
    dialog.value = { ...body, token: (dialog.value?.token ?? 0) + 1 };
  });
}

export function closeDialog() {
  dialog.value = null;
}

type FormDialog<T extends ReadonlyArray<DialogInput>> = {
  message: ComponentChildren;
  inputs: T;
  /** Label of the button that submits the form. */
  action: string;
  /** Context menu key of the element the dialog belongs to. */
  source: string | null;
  onSubmit: (values: DialogValues<T>) => void;
};

/**
 * Ask the user to fill in a form, or to confirm when `inputs` is empty.
 * The dialog fills one value per input, in order, so the tuple type holds.
 */
export function openFormDialog<const T extends ReadonlyArray<DialogInput>>({
  message,
  inputs,
  action,
  source,
  onSubmit
}: FormDialog<T>) {
  openDialog({
    kind: "form",
    message,
    inputs: [...inputs],
    action,
    onSubmit: onSubmit as (values: Array<string | boolean>) => void,
    source
  });
}

/** Report a command that failed. `reason` holds the output of git. */
export function openErrorDialog(message: string, reason: string | null = null) {
  openDialog({ kind: "error", message, reason });
}

export function openInfoDialog(message: ComponentChildren, body: ComponentChildren) {
  openDialog({ kind: "info", message, body });
}

/** Report a command that runs longer than the others. The response replaces it. */
export function openRunningDialog(message: string) {
  openDialog({ kind: "running", message });
}
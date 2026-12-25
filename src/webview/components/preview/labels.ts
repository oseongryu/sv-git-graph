import type { GitFileChange } from "@/backend/types";
import { abbrevCommit, INDEX } from "@/backend/utils/string";

export const baseName = (path: string) => path.split("/").pop() ?? path;

export function revisionLabel(hash: string | null) {
  if (hash === null) {
    return window.l10n.workingTree;
  }
  return hash === INDEX ? window.l10n.index : abbrevCommit(hash);
}

export function rangeLabel({ type, from, to }: GitFileChange) {
  if (type === "A") {
    return window.l10n.diffAdded;
  }
  if (type === "D") {
    return window.l10n.diffDeleted;
  }
  return `${revisionLabel(from)} ↔ ${revisionLabel(to)}`;
}
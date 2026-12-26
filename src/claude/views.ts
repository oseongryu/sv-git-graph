import type { LineIconName } from "@/webview/components/ui/LineIcon";

import { fill } from "./format";
import { SOON_DAYS, TRASH } from "./store";
import { text } from "./strings";

export type ViewItem = { name: string; icon: LineIconName; label: string; hint?: string };

/** 왼쪽 목록의 묶음과 그 안의 모아 보기. 프로젝트 묶음은 여기에 없다 */
export function viewGroups(): Array<{ id: string; title: string; views: Array<ViewItem> }> {
  const t = text();
  return [
    {
      id: "views",
      title: t.groupViews,
      views: [
        { name: "all", icon: "chat", label: t.viewAll },
        { name: "pinned", icon: "keep", label: t.viewPinned, hint: t.hintPinned },
        { name: "running", icon: "play", label: t.viewRunning },
        { name: "unfinished", icon: "clock", label: t.viewUnfinished, hint: t.hintUnfinished }
      ]
    },
    {
      id: "cleanup",
      title: t.groupCleanup,
      views: [
        { name: "expiring", icon: "clock", label: t.viewExpiring, hint: fill(t.hintExpiring, SOON_DAYS) },
        { name: "cleanup", icon: "trash", label: t.viewCleanup, hint: t.hintCleanup },
        { name: "subagents", icon: "stash", label: t.viewSubagents, hint: t.hintSubagents },
        { name: TRASH, icon: "trash", label: t.viewTrash, hint: t.trashNote }
      ]
    }
  ];
}
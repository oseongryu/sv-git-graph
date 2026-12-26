import type { LineIconName } from "@/webview/components/ui/LineIcon";

import { fill } from "./format";
import { SOON_DAYS, TRASH } from "./store";
import { text } from "./strings";

export type ViewItem = { name: string; icon: LineIconName; label: string; hint?: string };

export type ViewGroup = { id: string; title: string; views: Array<ViewItem> | null };

/** 왼쪽 목록의 묶음을 보이는 순서대로. `views` 가 `null` 인 묶음은 프로젝트들의 자리다 */
export function viewGroups(): Array<ViewGroup> {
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
    { id: "projects", title: t.groupProjects, views: null },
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
import { ConflictEditor } from "@/webview/components/conflict/ConflictEditor";
import { DiffPane } from "@/webview/components/preview/DiffView";
import { activeTab } from "@/webview/lib/tabs";

/** 보고 있는 탭의 내용. */
export function Preview() {
  const tab = activeTab.value;
  if (tab === null) {
    return null;
  }
  return tab.kind === "diff" ? <DiffPane tab={tab} /> : <ConflictEditor key={tab.key} tab={tab} />;
}
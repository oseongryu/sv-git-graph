import type { PreviewPlace } from "@/types";
import { DetailsDock } from "@/webview/components/commit/CommitDetails";
import { Preview } from "@/webview/components/preview/Preview";
import { GraphView } from "@/webview/layout/GraphView";
import { preferences } from "@/webview/lib/preferences";
import { detailsTarget } from "@/webview/lib/stores";
import { panelPlace } from "@/webview/lib/tabs";

const FILL = "minmax(0, 1fr)";

const ratio = (value: number) => `${(value * 100).toFixed(2)}%`;

function gridStyle(panel: PreviewPlace | null, detailsDocked: boolean) {
  const columns = `${FILL} ${ratio(preferences.previewWidth.value)}`;
  const rows = `${FILL} ${ratio(preferences.previewHeight.value)}`;

  if (panel === null) {
    return `grid-template: "graph" ${FILL} "details" auto / ${FILL}`;
  }
  if (panel === "right") {
    return `grid-template: "graph preview" ${FILL} "details preview" auto / ${columns}`;
  }
  return detailsDocked
    ? `grid-template: "graph graph" "details preview" / ${columns}; grid-template-rows: ${rows}`
    : `grid-template: "graph" "preview" / ${FILL}; grid-template-rows: ${rows}`;
}

/** 그래프, 아래에 붙은 상세, 미리보기 패널의 자리를 정한다. */
export function Workspace() {
  const panel = panelPlace.value;
  const docked = preferences.detailsPlace.value === "bottom" && detailsTarget.value !== null;

  return (
    <div data-workspace class="grid min-h-0 flex-1" style={gridStyle(panel, docked)}>
      <GraphView />
      {docked && <DetailsDock joined={panel === "bottom"} />}
      {panel !== null && <Preview />}
    </div>
  );
}
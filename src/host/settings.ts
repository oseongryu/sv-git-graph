import type { DateType } from "@/backend/types";
import type { WebviewConfig } from "@/types";

export const DEFAULT_CONFIG: Omit<WebviewConfig, "locale"> = {
  autoCenterCommitDetailsView: true,
  dateFormat: "Date & Time",
  fetchAndPrune: false,
  graphColours: [
    "#0085d9",
    "#d9008f",
    "#00d90a",
    "#d98500",
    "#a300d9",
    "#ff0000",
    "#00d9cc",
    "#e138e8",
    "#85d900",
    "#dc5b23",
    "#6f24d6",
    "#ffcc00"
  ],
  graphStyle: "rounded",
  initialLoadCommits: 300,
  loadMoreCommits: 100,
  showCurrentBranchByDefault: false
};

/** git 조회에만 쓰는 설정 — 호스트가 `config` 에 함께 실어 보낸다. */
export const settings: { dateType: DateType; showUncommittedChanges: boolean } = {
  dateType: "Author Date",
  showUncommittedChanges: true
};
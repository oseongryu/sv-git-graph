export type DateFormat = "Date & Time" | "Date Only" | "Relative";
export type GraphStyle = "rounded" | "angular";

export type WebviewConfig = Readonly<{
  autoCenterCommitDetailsView: boolean;
  dateFormat: DateFormat;
  fetchAndPrune: boolean;
  graphColours: readonly string[];
  graphStyle: GraphStyle;
  initialLoadCommits: number;
  loadMoreCommits: number;
  /** 설정에서 언어를 고르지 않았을 때 쓸 언어 */
  locale: string;
  showCurrentBranchByDefault: boolean;
}>;
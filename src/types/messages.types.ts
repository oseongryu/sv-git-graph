import type {
  ActionRequest,
  ActionResponse,
  GitFileChange,
  QueryRequest,
  QueryResponse
} from "@/backend/types";

export type GitRepoSet = { [repo: string]: GitRepoState };
export type GitRepoState = {
  /**
   * Width of the graph, date, author and commit column of the commit table, in
   * pixels, padding included. `null` while the browser sizes the table itself.
   * The description column takes the width the others leave.
   */
  columnWidths: number[] | null;
  /** 아직 커밋하지 않은 메시지 */
  commitMessage?: string;
};

export type RequestSaveRepoState = {
  command: "saveRepoState";
  repo: string;
  state: GitRepoState;
};

export type RequestViewDiff = {
  command: "viewDiff";
  repo: string;
  file: GitFileChange;
  ignoreSpace: boolean;
};
export type ResponseViewDiff = {
  command: "viewDiff";
  repo: string;
  file: GitFileChange;
  ignoreSpace: boolean;
  /** 읽지 못했으면 `null` */
  diff: string | null;
};

export type RequestMessage = ActionRequest | QueryRequest | RequestSaveRepoState | RequestViewDiff;

export type ResponseMessage = ActionResponse | QueryResponse | ResponseViewDiff;
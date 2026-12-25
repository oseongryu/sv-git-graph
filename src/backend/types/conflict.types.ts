export type ConflictOperation = "merge" | "cherry-pick" | "revert" | "rebase";
export type ConflictSide = "current" | "incoming";

/** `current`·`incoming` 은 그 쪽에 파일이 남아 있는지다. */
export type ConflictFile = { path: string } & Record<ConflictSide, boolean>;

export type ConflictState = { operation: ConflictOperation | null; files: ConflictFile[] };
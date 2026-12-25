/** 부모가 없는 커밋을 비교할 때 쓰는 빈 트리 */
export const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

/** 커밋 해시 자리에 넣는 스테이지 */
export const INDEX = "INDEX";

export function abbrevCommit(commitHash: string) {
  return commitHash.substring(0, 8);
}
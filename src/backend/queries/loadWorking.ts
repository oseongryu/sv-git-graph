import type { Git } from "@/backend/git";
import type {
  GitFileChange,
  GitFileChangeType,
  GitTracking,
  GitWorking
} from "@/backend/types";
import { INDEX } from "@/backend/utils/string";

type WorkingTree = GitWorking & { changes: number; tracking: GitTracking | null };

const TYPES: Record<string, GitFileChangeType> = { A: "A", C: "A", D: "D", R: "R", "?": "A" };

/** `-z` 출력에서 이름 변경(`2`)은 원래 경로를 다음 칸에 하나 더 쓴다. */
function parseStatus(status: string): WorkingTree {
  const staged: GitFileChange[] = [];
  const unstaged: GitFileChange[] = [];
  let changes = 0;
  let upstream: string | null = null;
  let counts = [0, 0];

  function add(code: string, path: string, original: string, inIndex: boolean) {
    if (code === ".") {
      return;
    }
    const type = TYPES[code] ?? "M";
    (inIndex ? staged : unstaged).push({
      oldFilePath: type === "R" ? original : path,
      newFilePath: path,
      type,
      additions: null,
      deletions: null,
      from: inIndex ? "HEAD" : INDEX,
      to: inIndex ? INDEX : null,
      untracked: code === "?"
    });
  }

  const entries = status.split("\0");
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;
    if (entry.startsWith("# branch.upstream ")) {
      upstream = entry.slice(18);
    } else if (entry.startsWith("# branch.ab ")) {
      counts = (entry.match(/\d+/g) ?? []).map(Number);
    } else if (entry.startsWith("? ")) {
      changes++;
      add("?", entry.slice(2).replace(/\/$/, ""), "", false);
    } else if (/^[12] /.test(entry)) {
      changes++;
      const renamed = entry.startsWith("2");
      const path = entry.split(" ").slice(renamed ? 9 : 8).join(" ");
      const original = renamed ? (entries[++i] ?? path) : path;
      add(entry[2]!, path, original, true);
      add(entry[3]!, path, original, false);
    } else if (entry.startsWith("u ")) {
      changes++;
    }
  }

  const [ahead = 0, behind = 0] = counts;
  return {
    staged,
    unstaged,
    changes,
    tracking: upstream === null ? null : { upstream, ahead, behind }
  };
}

export async function loadWorking(git: Git): Promise<WorkingTree> {
  const args = ["status", "--porcelain=v2", "--branch", "-z", "--untracked-files=all"];
  return parseStatus((await git.query(args)) ?? "");
}
export type ConflictBlock = {
  kind: "conflict";
  currentLabel: string;
  incomingLabel: string;
  current: string;
  incoming: string;
};
type ConflictPart = { kind: "text"; text: string } | ConflictBlock;

/** 줄바꿈을 보존해 나눈다 — 이어 붙이면 원문이 그대로 나온다. */
function splitLines(text: string): string[] {
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

/** 표식이 없거나 짝이 맞지 않으면 `null`. */
export function parseConflicts(content: string): ConflictPart[] | null {
  const parts: ConflictPart[] = [];
  let text = "";
  let block: ConflictBlock | null = null;
  let section: "current" | "base" | "incoming" = "current";

  for (const line of splitLines(content)) {
    if (block === null) {
      if (line.startsWith("<<<<<<< ")) {
        if (text !== "") {
          parts.push({ kind: "text", text });
          text = "";
        }
        block = {
          kind: "conflict",
          currentLabel: line.slice(8).trim(),
          incomingLabel: "",
          current: "",
          incoming: ""
        };
        section = "current";
      } else {
        text += line;
      }
    } else if (section === "current" && line.startsWith("||||||| ")) {
      section = "base";
    } else if (section !== "incoming" && line.trimEnd() === "=======") {
      section = "incoming";
    } else if (section === "incoming" && line.startsWith(">>>>>>> ")) {
      block.incomingLabel = line.slice(8).trim();
      parts.push(block);
      block = null;
    } else if (section !== "base") {
      block[section] += line;
    }
  }

  if (block !== null || !parts.some((part) => part.kind === "conflict")) {
    return null;
  }
  if (text !== "") {
    parts.push({ kind: "text", text });
  }
  return parts;
}
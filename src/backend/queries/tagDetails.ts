import type { Git } from "@/backend/git";
import type { QueryResult } from "@/backend/types";

const FORMAT = [
  "%(objecttype)",
  "%(taggername)",
  "%(taggeremail:trim)",
  "%(taggerdate:unix)",
  "%(contents)"
].join("%00");

export async function tagDetails(git: Git, tagName: string): Promise<QueryResult<"tagDetails">> {
  const output = await git.query([
    "for-each-ref",
    `--format=${FORMAT}`,
    `refs/tags/${tagName}`
  ]);
  if (!output) {
    return { tagName, tag: null };
  }
  const [type, tagger = "", email = "", date = "0", ...message] = output.split("\0");
  return {
    tagName,
    tag: {
      annotated: type === "tag",
      tagger,
      email,
      date: Number(date),
      message: message.join("\0").trimEnd()
    }
  };
}
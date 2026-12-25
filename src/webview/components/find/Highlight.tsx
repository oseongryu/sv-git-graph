import type { ComponentChildren } from "preact";

import { findPattern } from "@/webview/lib/find";

/** 찾는 말과 맞는 부분을 표시한 글. */
export function Highlight({ text }: { text: string }) {
  const pattern = findPattern.value;
  if (!pattern) {
    return <>{text}</>;
  }

  const parts: Array<ComponentChildren> = [];
  let rest = text;
  for (let found = pattern.exec(rest); found !== null && found[0] !== ""; found = pattern.exec(rest)) {
    parts.push(
      rest.slice(0, found.index),
      <mark class="rounded-xs bg-find text-inherit">{found[0]}</mark>
    );
    rest = rest.slice(found.index + found[0].length);
  }
  return <>{[...parts, rest]}</>;
}
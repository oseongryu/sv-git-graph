import { useEffect, useRef } from "preact/hooks";

import { IconButton } from "@/webview/components/ui/IconButton";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import {
  changeFind,
  closeFind,
  findCase,
  findCurrent,
  findMatches,
  findOpen,
  findPattern,
  findQuery,
  findRegex,
  stepFind
} from "@/webview/lib/find";

function countLabel() {
  const total = findMatches.value.length;
  if (findQuery.value === "") {
    return "";
  }
  if (total === 0) {
    return window.l10n.findNone;
  }
  const position = findMatches.value.indexOf(findCurrent.value ?? "") + 1;
  return window.l10n.findCount
    .replace("{0}", position === 0 ? "?" : String(position))
    .replace("{1}", String(total));
}

function Widget() {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const failed =
    findPattern.value === undefined || (findQuery.value !== "" && findMatches.value.length === 0);
  const none = findMatches.value.length === 0;

  return (
    <div
      role="search"
      class="absolute top-0 right-4 z-10 flex max-w-[calc(100%-2rem)] items-center gap-1 rounded-b-md border border-t-0 border-line bg-menu p-1.5 text-menu-fg shadow-md"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          closeFind();
        }
      }}
    >
      <input
        ref={input}
        type="text"
        data-find
        class={`h-6 w-64 min-w-0 rounded-sm bg-input px-2 text-input-fg outline-1 ${
          failed ? "outline-git-deleted" : "outline-line focus:outline-focus"
        }`}
        placeholder={window.l10n.findPlaceholder}
        aria-label={window.l10n.find}
        value={findQuery.value}
        onInput={(event) => {
          const { value } = event.currentTarget;
          changeFind(() => (findQuery.value = value));
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.isComposing) {
            event.preventDefault();
            stepFind(event.shiftKey ? -1 : 1);
          }
        }}
      />
      <IconButton
        title={window.l10n.findCase}
        pressed={findCase.value}
        onClick={() => changeFind(() => (findCase.value = !findCase.value))}
      >
        Aa
      </IconButton>
      <IconButton
        title={window.l10n.findRegex}
        pressed={findRegex.value}
        onClick={() => changeFind(() => (findRegex.value = !findRegex.value))}
      >
        .*
      </IconButton>
      <span role="status" class="min-w-20 px-1 text-center whitespace-nowrap">
        {countLabel()}
      </span>
      <IconButton title={window.l10n.findPrevious} disabled={none} onClick={() => stepFind(-1)}>
        <LineIcon name="up" />
      </IconButton>
      <IconButton title={window.l10n.findNext} disabled={none} onClick={() => stepFind(1)}>
        <LineIcon name="down" />
      </IconButton>
      <IconButton title={window.l10n.close} onClick={closeFind}>
        <LineIcon name="close" />
      </IconButton>
    </div>
  );
}

export function FindWidget() {
  return findOpen.value ? <Widget /> : null;
}
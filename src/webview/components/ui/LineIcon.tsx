import { Icon } from "./Icons";

const PATHS = {
  fetch: "M8 2v8M4.5 6.5 8 10l3.5-3.5M3 13.5h10",
  pull: "M8 3v10M4 9l4 4 4-4",
  push: "M8 13V3M4 7l4-4 4 4",
  find: "M10.2 10.2 14 14M11.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z",
  head: "M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3M11.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z",
  refresh: "M13 3v3.5H9.5M12.7 6.3A5 5 0 1 0 13 9",
  up: "M4 10l4-4 4 4",
  down: "M4 6l4 4 4-4",
  close: "M4 4l8 8M12 4l-8 8",
  open: "M9 2.5h4.5V7M13.5 2.5 8 8M7 3.5H3v9.5h9.5V9",
  copy: "M5.5 5.5h7v8h-7zM3.5 10.5v-8h7",
  tree: "M3 3.5h4M6 8h7M6 12.5h7M4 5v7.5h2M4 8h2",
  list: "M3 4h10M3 8h10M3 12h10",
  check: "M3.5 8.5l3 3 6-7",
  left: "M10 4 6 8l4 4",
  right: "M6 4l4 4-4 4",
  placeRight: "M2.5 3h11v10h-11zM8.5 3v10",
  placeBottom: "M2.5 3h11v10h-11zM2.5 8.5h11",
  placeTab: "M2.5 13V3h5v2.5h6V13zM7.5 5.5h-5",
  graph: "M5 5v6M5 5.5c0 3 6 1 6 4.5M5 5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM5 14a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM11 13a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z",
  split: "M2.5 3h11v10h-11zM8 3v10M4.5 6h1.5M4.5 9h1.5M10 6h1.5M10 9h1.5",
  inline: "M2.5 3h11v10h-11zM5 6h6M5 8h6M5 10h4",
  collapse: "M3 8h10M8 1.5v4M6 3.8l2 2 2-2M8 14.5v-4M6 12.2l2-2 2 2",
  space: "M2.5 7v3.5h11V7",
  settings:
    "M2.5 5h5M10.5 5h3M2.5 11h3M8.5 11h5M9 3.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM7 9.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z",
  terminal: "M2.5 3h11v10h-11zM5 6l2 2-2 2M8.5 10.5h3",
  add: "M8 3v10M3 8h10",
  minus: "M3 8h10",
  filter: "M2.5 4h11M4.5 8h7M6.5 12h3",
  discard: "M6 3.5 3 6.5l3 3M3 6.5h6.5a3.25 3.25 0 0 1 0 6.5H6",
  more: "M3 8a.6.6 0 1 0 1.2 0 .6.6 0 1 0-1.2 0M7.4 8a.6.6 0 1 0 1.2 0 .6.6 0 1 0-1.2 0M11.8 8a.6.6 0 1 0 1.2 0 .6.6 0 1 0-1.2 0",
  sidebar: "M2.5 3h11v10h-11zM6.5 3v10",
  stash: "M2.5 9.5h3l1 2h3l1-2h3v4h-11zM4 7h8M5 4.5h6",
  chat: "M2.5 3.5h11v7.5H8l-3 2.5V11H2.5z",
  play: "M5 3.5v9l7-4.5z",
  keep: "M4.5 2.5h7v11L8 10.5l-3.5 3z",
  trash: "M3 4.5h10M6.5 4.5v-2h3v2M4.5 4.5l.5 9h6l.5-9M6.75 7v4M9.25 7v4",
  edit: "M3 13l.5-2.5 7-7 2 2-7 7zM9.5 4.5l2 2",
  folder: "M2.5 4.5h4L8 6h5.5v6.5h-11z",
  clock: "M8 4.5V8l2.5 1.5M13.5 8a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0Z"
} as const;

export type LineIconName = keyof typeof PATHS;

export function LineIcon({ name, class: className }: { name: LineIconName; class?: string }) {
  return (
    <Icon class={className ?? "size-4 shrink-0"}>
      <path
        d={PATHS[name]}
        fill="none"
        stroke="currentColor"
        stroke-width="1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </Icon>
  );
}
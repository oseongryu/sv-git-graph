import type { ComponentChildren } from "preact";

import { fill } from "../format";
import type { Row } from "../store";
import { openHere, SOON_DAYS } from "../store";
import { text } from "../strings";

const TONES = {
  plain: "text-muted",
  good: "text-git-added",
  warn: "text-git-modified",
  bad: "text-git-deleted"
};

type Tone = keyof typeof TONES;

export function Badge({ tone = "plain", children }: { tone?: Tone; children: ComponentChildren }) {
  return (
    <span
      class={`shrink-0 rounded-sm border border-line-soft px-1 text-[11px] leading-4 whitespace-nowrap ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

function badgesOf(row: Row): Array<[Tone, string]> {
  const t = text();
  const found: Array<[Tone, string]> = [];
  if (openHere.value.has(row.id)) {
    found.push(["good", t.badgeHere]);
  } else if (row.running !== null) {
    found.push(["good", row.running.busy ? t.badgeBusy : t.badgeRunning]);
  } else if (row.unfinished) {
    found.push(["warn", t.badgeUnfinished]);
  }
  for (const reason of row.reasons) {
    if (reason === "noFolder") {
      found.push(["warn", t.badgeNoFolder]);
    } else {
      found.push(["plain", reason === "orphan" ? t.badgeOrphan : t.badgeEmpty]);
    }
  }
  if (row.scheduled > 0) {
    found.push(["plain", fill(t.badgeLoop, row.scheduled)]);
  }
  if (row.daysLeft !== null && row.daysLeft <= SOON_DAYS && row.running === null) {
    found.push(["bad", row.daysLeft <= 0 ? t.badgeExpireNow : fill(t.badgeExpire, row.daysLeft)]);
  }
  return found;
}

export function Badges({ row }: { row: Row }) {
  return (
    <>
      {badgesOf(row).map(([tone, label]) => (
        <Badge key={label} tone={tone}>
          {label}
        </Badge>
      ))}
    </>
  );
}
import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";

import { Button } from "@/webview/components/ui/Button";
import { IconButton } from "@/webview/components/ui/IconButton";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { SectionTitle } from "@/webview/components/ui/Toolbar";

import {
  canMove,
  canResume,
  copyText,
  dropParts,
  isIdle,
  renameSession,
  resume,
  resumeMenu,
  saveNote,
  setPinned,
  showMenuBelow,
  titleOf,
  trashSessions
} from "../actions";
import type { Prompt } from "../api";
import { fill, formatAgo, formatBytes, formatFullMoment, formatMoment, tilde } from "../format";
import type { Row } from "../store";
import { index, openHere } from "../store";
import { text } from "../strings";
import { Badges } from "./Badge";

/** 처음에 보이는 요청 수 */
const PROMPTS_SHOWN = 30;

function Section({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section class="border-t border-line-soft px-4 py-3">
      <div class="mb-1.5">
        <SectionTitle>{title}</SectionTitle>
      </div>
      {children}
    </section>
  );
}

/** 긴 글은 접어 두고 누르면 편다 */
function Folded({ value, lines }: { value: string; lines: "line-clamp-3" | "line-clamp-[12]" }) {
  const [open, setOpen] = useState(false);
  return (
    <p
      class={`cursor-pointer wrap-anywhere whitespace-pre-wrap ${open ? "" : lines}`}
      onClick={() => getSelection()?.isCollapsed !== false && setOpen(!open)}
    >
      {value}
    </p>
  );
}

function Info({ label, children }: { label: string; children: ComponentChildren }) {
  return (
    <>
      <dt class="text-muted">{label}</dt>
      <dd class="min-w-0 wrap-anywhere">{children}</dd>
    </>
  );
}

function Path({ value }: { value: string }) {
  const home = index.value?.userHome ?? "";
  return (
    <button
      type="button"
      class="cursor-pointer text-left wrap-anywhere hover:underline"
      title={`${window.l10n.copyRepoPath}\n${value}`}
      onClick={() => copyText(value)}
    >
      {tilde(value, home)}
    </button>
  );
}

function expiry(row: Row) {
  const t = text();
  if (row.daysLeft === null) {
    return t.expirePinned;
  }
  return row.daysLeft <= 0 ? t.expireNow : fill(t.expireIn, row.daysLeft);
}

function Facts({ row }: { row: Row }) {
  const t = text();
  return (
    <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 px-4 pb-3">
      {row.cwd !== null && (
        <Info label={t.infoFolder}>
          <Path value={row.cwd} />
          {row.folder?.exists === false && (
            <span class="ml-2 text-git-modified">{t.badgeNoFolder}</span>
          )}
        </Info>
      )}
      {row.lastCwd !== null && row.lastCwd !== row.cwd && (
        <Info label={t.infoLastFolder}>
          <Path value={row.lastCwd} />
        </Info>
      )}
      {row.branch !== null && row.branch !== "HEAD" && <Info label={t.infoBranch}>{row.branch}</Info>}
      <Info label={t.infoPeriod}>
        <span title={formatFullMoment(row.endedAt)}>
          {row.startedAt !== null && `${formatMoment(row.startedAt)} – `}
          {formatMoment(row.endedAt)} ({formatAgo(row.endedAt)})
        </span>
      </Info>
      {row.model !== null && <Info label={t.infoModel}>{row.model}</Info>}
      {row.version !== null && <Info label={t.infoVersion}>{row.version}</Info>}
      {row.compactions > 0 && (
        <Info label={t.infoCompact}>{fill(t.infoCompactTimes, row.compactions)}</Info>
      )}
      <Info label={t.infoExpire}>
        <span class={row.daysLeft !== null && row.daysLeft <= 7 ? "text-git-deleted" : ""}>
          {expiry(row)}
        </span>
      </Info>
    </dl>
  );
}

const PART_COLORS = ["bg-focus", "bg-git-modified", "bg-git-added", "bg-muted"];

function Sizes({ row }: { row: Row }) {
  const t = text();
  const idle = canMove(row);
  const parts = [
    { label: t.sizeLog, bytes: row.bytes },
    {
      label: fill(t.sizeSubagents, row.subagents.count),
      bytes: row.subagents.bytes,
      drop: () => dropParts([row], "subagents")
    },
    {
      label: fill(t.sizeToolResults, row.toolResults.count),
      bytes: row.toolResults.bytes,
      drop: () => dropParts([row], "toolResults")
    },
    { label: t.sizeOther, bytes: row.otherBytes }
  ].map((part, at) => ({ ...part, color: PART_COLORS[at]! }));

  return (
    <Section title={`${t.sizeTitle} · ${formatBytes(row.total)}`}>
      {row.total > 0 && (
        <div class="mb-2 flex h-1.5 overflow-hidden rounded-full bg-line-soft">
          {parts.map((part) => (
            <span
              key={part.label}
              class={part.color}
              style={`width: ${((part.bytes / row.total) * 100).toFixed(2)}%`}
            />
          ))}
        </div>
      )}
      <ul>
        {parts
          .filter((part) => part.bytes > 0)
          .map((part) => (
            <li key={part.label} class="flex h-6 items-center gap-2">
              <span class={`size-2 shrink-0 rounded-full ${part.color}`} />
              <span class="min-w-0 flex-1 truncate">{part.label}</span>
              <span class="text-muted tabular-nums">{formatBytes(part.bytes)}</span>
              {part.drop !== undefined && idle && (
                <button
                  type="button"
                  class="cursor-pointer rounded-sm px-1 text-xs underline underline-offset-2 hover:text-focus"
                  onClick={part.drop}
                >
                  {t.sizeDrop}
                </button>
              )}
            </li>
          ))}
      </ul>
    </Section>
  );
}

/** 쓰는 동안 목록이 다시 읽혀도 지워지지 않게 쓰던 글을 따로 둔다 */
function Note({ row }: { row: Row }) {
  const t = text();
  const [draft, setDraft] = useState(row.note);
  return (
    <Section title={t.noteTitle}>
      <textarea
        class="block min-h-14 w-full resize-y rounded-sm bg-input px-2 py-1 text-input-fg outline-1 outline-line placeholder:text-muted focus:outline-focus"
        placeholder={t.notePlaceholder}
        aria-label={t.noteTitle}
        value={draft}
        onInput={(event) => setDraft(event.currentTarget.value)}
        onBlur={() => saveNote(row, draft.trim())}
      />
    </Section>
  );
}

function Prompts({ row }: { row: Row }) {
  const t = text();
  const [all, setAll] = useState(false);
  const kept = row.prompts;
  const shown = all ? kept : kept.slice(-PROMPTS_SHOWN);
  const hidden = kept.length - shown.length;
  const dropped = row.promptCount - kept.length;
  const first = row.promptCount - shown.length;

  return (
    <Section title={fill(t.promptsTitle, row.promptCount)}>
      {dropped > 0 && hidden === 0 && (
        <p class="mb-2 text-xs text-muted">{fill(t.promptsDropped, dropped)}</p>
      )}
      {hidden > 0 && (
        <button
          type="button"
          class="mb-2 cursor-pointer text-xs underline underline-offset-2 hover:text-focus"
          onClick={() => setAll(true)}
        >
          {fill(t.promptsEarlier, hidden)}
        </button>
      )}
      <ol class="space-y-2 border-l border-line pl-3">
        {shown.map((prompt, at) => (
          <li key={first + at}>
            {prompt.at !== null && (
              <time class="block text-xs text-muted" title={formatFullMoment(prompt.at)}>
                {formatMoment(prompt.at)}
              </time>
            )}
            <Folded value={prompt.text} lines="line-clamp-3" />
          </li>
        ))}
      </ol>
    </Section>
  );
}

function Quote({ title, value }: { title: string; value: Prompt }) {
  return (
    <Section title={value.at === null ? title : `${title} · ${formatMoment(value.at)}`}>
      <Folded value={value.text} lines="line-clamp-[12]" />
    </Section>
  );
}

function Actions({ row }: { row: Row }) {
  const t = text();
  const here = openHere.value.has(row.id);
  const elsewhere =
    row.running === null || here ? null : fill(t.runningElsewhere, row.running.pid);
  const settling = isIdle(row) && row.settling ? t.settling : null;

  return (
    <div class="flex flex-wrap items-center gap-1.5 px-4 pb-3">
      {!row.orphan && (
        <>
          <Button
            variant="primary"
            disabled={!here && !canResume(row)}
            title={elsewhere ?? undefined}
            onClick={() => resume(row)}
          >
            <LineIcon name={here ? "terminal" : "play"} class="size-3.5" />
            {here ? t.showTerminal : t.resume}
          </Button>
          <Button
            title={t.resumeMore}
            aria-label={t.resumeMore}
            class="px-1!"
            onClick={(event) => showMenuBelow(event, `more-${row.id}`, resumeMenu(row))}
          >
            <LineIcon name="down" class="size-3.5" />
          </Button>
        </>
      )}
      {(elsewhere ?? settling) !== null && (
        <span class="text-xs text-muted">{elsewhere ?? settling}</span>
      )}
      <span class="grow" />
      {canMove(row) && (
        <IconButton title={t.toTrash} onClick={() => trashSessions([row])}>
          <LineIcon name="trash" />
        </IconButton>
      )}
    </div>
  );
}

export function SessionDetail({ row }: { row: Row }) {
  const t = text();
  const idle = isIdle(row);

  return (
    <article class="h-full overflow-y-auto">
      <header class="px-4 pt-3 pb-2">
        <div class="flex items-start gap-1">
          <h2 class={`min-w-0 flex-1 py-0.5 font-semibold wrap-anywhere ${row.label === "" ? "text-muted" : ""}`}>
            {titleOf(row)}
          </h2>
          {!row.orphan && idle && (
            <IconButton title={t.rename} onClick={() => renameSession(row)}>
              <LineIcon name="edit" />
            </IconButton>
          )}
          <IconButton
            title={row.pinned ? t.unpin : `${t.pin}\n${t.hintPinned}`}
            pressed={row.pinned}
            onClick={() => setPinned([row], !row.pinned)}
          >
            <LineIcon name="keep" />
          </IconButton>
        </div>
        <div class="mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden">
          <Badges row={row} />
        </div>
      </header>
      <Actions row={row} />
      <Facts row={row} />
      <Note row={row} />
      <Sizes row={row} />
      {row.recap !== null && <Quote title={t.recapTitle} value={row.recap} />}
      {row.loop !== null && (
        <Section title={fill(t.loopTitle, row.scheduled)}>
          <Folded value={row.loop} lines="line-clamp-3" />
        </Section>
      )}
      {row.promptCount > 0 && <Prompts row={row} />}
      {row.answer !== null && <Quote title={t.answerTitle} value={row.answer} />}
    </article>
  );
}
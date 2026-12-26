import { signal } from "@preact/signals";
import type { Signal } from "@preact/signals";
import { useEffect, useId, useRef, useState } from "preact/hooks";

import type { Preferences } from "@/types";
import type { SettingGroup, SettingItem } from "@/webview/components/settings/model";
import { keysOf, searchText } from "@/webview/components/settings/model";
import { Button } from "@/webview/components/ui/Button";
import { Checkbox } from "@/webview/components/ui/Checkbox";
import { IconButton } from "@/webview/components/ui/IconButton";
import { LineIcon } from "@/webview/components/ui/LineIcon";
import { Select } from "@/webview/components/ui/Select";
import { openFormDialog } from "@/webview/lib/overlay";
import {
  isModified,
  preferences,
  resetPreference,
  resetPreferences,
  savePreferences
} from "@/webview/lib/preferences";

const query = signal("");
const onlyModified = signal(false);

const INPUT_CLASS =
  "w-full rounded-sm bg-input px-2 py-1 text-input-fg outline-1 outline-line placeholder:text-muted focus:outline-focus";

function Control({ item, id }: { item: SettingItem; id: string }) {
  switch (item.kind) {
    case "choice": {
      const saved = preferences[item.key].value;
      return (
        <Select
          id={id}
          value={item.options.some(([value]) => value === saved) ? saved : item.options[0]![0]}
          options={item.options.map(([value, label]) => ({ value, label }))}
          onChange={(value) => savePreferences({ [item.key]: value })}
        />
      );
    }
    case "text":
      return (
        <input
          id={id}
          type="text"
          spellcheck={false}
          class={INPUT_CLASS}
          placeholder={item.placeholder}
          value={preferences[item.key].value}
          onChange={(event) => savePreferences({ [item.key]: event.currentTarget.value.trim() })}
        />
      );
    case "toggles":
      return (
        <div class="flex gap-4">
          {item.keys.map(([key, label]) => (
            <Checkbox
              key={key}
              label={label}
              checked={preferences[key].value}
              onInput={(event) => savePreferences({ [key]: event.currentTarget.checked })}
            />
          ))}
        </div>
      );
    case "fix":
      return (
        <Button onClick={() => savePreferences({ windowPlace: "fixed" })}>
          {window.l10n.windowFixAgain}
        </Button>
      );
    case "pick":
      return (
        <Select
          id={id}
          value={item.value}
          options={item.options.map(([value, label]) => ({ value, label }))}
          onChange={item.onChange}
        />
      );
    case "info":
      return (
        <output id={id} class="tabular-nums">
          {item.value}
        </output>
      );
    default:
      return null;
  }
}

function Setting({ item, group }: { item: SettingItem; group: SettingGroup }) {
  const id = useId();
  const keys = keysOf(item);
  const modified = keys.some(isModified);

  return (
    <div
      data-setting={keys[0] ?? ("id" in item ? item.id : undefined)}
      class={`group/setting flex flex-col gap-1.5 border-l-2 py-2.5 pr-2 pl-3 focus-within:bg-btn hover:bg-btn ${
        modified ? "border-focus" : "border-transparent"
      }`}
    >
      {item.kind !== "fix" && (
        <div class="flex h-5 items-center gap-2">
          <label for={id} class="min-w-0 truncate">
            <span class="text-muted">{group.title}: </span>
            <b>{item.title}</b>
          </label>
          {modified && (
            <span class="opacity-0 group-focus-within/setting:opacity-100 group-hover/setting:opacity-100">
              <IconButton
                title={window.l10n.settingReset}
                onClick={() => keys.forEach(resetPreference)}
              >
                <LineIcon name="discard" class="size-3.5" />
              </IconButton>
            </span>
          )}
        </div>
      )}
      {item.kind === "toggle" ? (
        <span class="flex items-start gap-2">
          <Checkbox
            id={id}
            label=""
            checked={preferences[item.key].value}
            onInput={(event) => savePreferences({ [item.key]: event.currentTarget.checked })}
          />
          <label for={id} class="cursor-pointer text-muted">
            {item.note ?? window.l10n.settingOn}
          </label>
        </span>
      ) : (
        <>
          {item.note !== undefined && <p class="text-muted">{item.note}</p>}
          <div class={item.kind === "text" || item.kind === "info" ? "max-w-xl" : "max-w-xs"}>
            <Control item={item} id={id} />
          </div>
        </>
      )}
    </div>
  );
}

function filterGroups(groups: Array<SettingGroup>) {
  const words = query.value.toLowerCase().split(/\s+/).filter(Boolean);
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        const text = searchText(group, item);
        return (
          words.every((word) => text.includes(word)) &&
          (!onlyModified.value || keysOf(item).some(isModified))
        );
      })
    }))
    .filter(({ items }) => items.length > 0);
}

function confirmReset() {
  openFormDialog({
    message: window.l10n.dialogSettingsReset,
    inputs: [],
    action: window.l10n.settingsReset,
    source: null,
    onSubmit: resetPreferences
  });
}

type SettingsEditorProps = {
  /** 그릴 때마다 부른다. 다른 값에 딸린 항목이 그때그때 달라진다 */
  groups: () => Array<SettingGroup>;
  /** 열 때 보일 항목. 보이고 나면 `null` 로 되돌린다 */
  target?: Signal<keyof Preferences | null>;
};

/** 검색하고 묶음으로 옮겨 다니는 설정 화면 */
export function SettingsEditor({ groups: load, target: wanted }: SettingsEditorProps) {
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const groups = filterGroups(load());
  const [current, setCurrent] = useState<string | undefined>(undefined);
  const count = groups.reduce((sum, { items }) => sum + items.length, 0);
  const target = wanted?.value ?? null;

  useEffect(() => {
    if (wanted === undefined || target === null) {
      search.current!.focus();
      return;
    }
    query.value = "";
    onlyModified.value = false;
    requestAnimationFrame(() => {
      const item = list.current?.querySelector<HTMLElement>(`[data-setting="${target}"]`);
      item?.scrollIntoView({ block: "start" });
      item?.querySelector<HTMLElement>("select, input")?.focus({ preventScroll: true });
    });
    wanted.value = null;
  }, [target]);

  function follow() {
    const box = list.current!;
    const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 2;
    const heads = [...box.querySelectorAll<HTMLElement>("[data-group]")];
    const seen = heads.filter((head) => head.offsetTop <= box.scrollTop + 24);
    setCurrent((atEnd && box.scrollTop > 0 ? heads : seen).at(-1)?.dataset.group);
  }

  function goTo(id: string) {
    list.current!.querySelector(`[data-group="${id}"]`)?.scrollIntoView({ block: "start" });
    setCurrent(id);
  }

  return (
    <section
      data-settings
      aria-label={window.l10n.settings}
      class="@container absolute inset-0 flex flex-col bg-editor text-ui"
    >
      <header class="mx-auto flex w-full max-w-5xl shrink-0 items-center gap-1 px-6 pt-4 pb-3">
        <input
          ref={search}
          type="text"
          spellcheck={false}
          aria-label={window.l10n.settingsSearch}
          placeholder={window.l10n.settingsSearch}
          class={INPUT_CLASS}
          value={query.value}
          onInput={(event) => (query.value = event.currentTarget.value)}
        />
        <span class="shrink-0 px-2 text-muted">
          {window.l10n.settingsCount.replace("{0}", String(count))}
        </span>
        <IconButton
          title={window.l10n.settingsModified}
          pressed={onlyModified.value}
          onClick={() => (onlyModified.value = !onlyModified.value)}
        >
          <LineIcon name="filter" />
        </IconButton>
        <IconButton title={`${window.l10n.settingsReset}…`} onClick={confirmReset}>
          <LineIcon name="discard" />
        </IconButton>
      </header>
      <div class="mx-auto flex min-h-0 w-full max-w-5xl flex-1 border-t border-line-soft">
        <nav
          aria-label={window.l10n.settings}
          class="flex w-52 shrink-0 flex-col overflow-y-auto border-r border-line-soft py-3 pl-4 @max-2xl:hidden"
        >
          {groups.map(({ id, title }, index) => {
            const active = id === (current ?? groups[0]?.id) || (groups.length === 1 && index === 0);
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? "true" : undefined}
                class={`cursor-pointer truncate rounded-l-sm px-2 py-1 text-left outline-none hover:bg-btn-hover focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-focus ${
                  active ? "bg-row-selected" : "text-tab-fg"
                }`}
                onClick={() => goTo(id)}
              >
                {title}
              </button>
            );
          })}
        </nav>
        <div
          ref={list}
          class="relative min-w-0 flex-1 overflow-y-auto px-6 pb-10"
          onScroll={follow}
        >
          {groups.length === 0 && <p class="py-6 text-muted">{window.l10n.settingsNone}</p>}
          {groups.map((group) => (
            <section key={group.id} data-group={group.id} aria-label={group.title}>
              <h2 class="pt-4 pb-1.5 text-lg font-semibold">{group.title}</h2>
              {group.items.map((item) => (
                <Setting key={keysOf(item)[0] ?? item.kind} item={item} group={group} />
              ))}
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}
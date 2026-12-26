import { useEffect, useId, useRef, useState } from "preact/hooks";

import { Icon } from "./Icons";
import { LineIcon } from "./LineIcon";

type DropdownOption = {
  label: string;
  value: string;
};

type DropdownProps = {
  label: string;
  options: Array<DropdownOption>;
  values: Array<string>;
  onChange: (values: Array<string>) => void;
  /** 여러 개를 고를 수 있다. 하나도 고르지 않은 상태의 이름이며 목록 맨 위에 놓인다. */
  allLabel?: string;
  /** 고른 것이 없을 때 단추에 보이는 글자 */
  placeholder?: string;
  class?: string;
  disabled?: boolean;
};

const ALL = "";
/** 목록의 가장 큰 크기. `max-h-96`, `max-w-96` 과 같다 */
const MAX_SIZE = 384;
const MIN_ROOM = 200;
const EDGE = 8;

export function Dropdown({
  label,
  options,
  values,
  onChange,
  allLabel,
  placeholder,
  class: className,
  disabled = false
}: DropdownProps) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [place, setPlace] = useState({ up: false, right: false, room: MAX_SIZE });

  const open = expanded && !disabled;
  const multiple = allLabel !== undefined;

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const id = useId();
  const labelId = `${id}-label`;
  const valueId = `${id}-value`;
  const listId = `${id}-list`;

  const all = multiple ? [{ label: allLabel, value: ALL }, ...options] : options;
  const chosen = new Set(multiple && values.length === 0 ? [ALL] : values);
  const selected = all.filter((option) => chosen.has(option.value));
  const matches = all.filter((option) => option.label.toLowerCase().includes(query.toLowerCase()));
  const active = Math.min(activeIndex, matches.length - 1);

  useEffect(() => {
    if (!open) {
      return;
    }

    inputRef.current?.focus();

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setExpanded(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open]);

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function close() {
    setExpanded(false);
    triggerRef.current?.focus();
  }

  function toggle() {
    if (open) {
      setExpanded(false);
      return;
    }
    const box = triggerRef.current!.getBoundingClientRect();
    const below = window.innerHeight - box.bottom - EDGE;
    const above = box.top - EDGE;
    const up = below < MIN_ROOM && above > below;
    setPlace({
      up,
      right: box.left + MAX_SIZE > window.innerWidth && box.right >= MAX_SIZE,
      room: Math.min(MAX_SIZE, up ? above : below)
    });
    setQuery("");
    setActiveIndex(
      Math.max(
        all.findIndex((option) => chosen.has(option.value)),
        0
      )
    );
    setExpanded(true);
  }

  function select(option: DropdownOption | undefined) {
    if (option === undefined) {
      return;
    }
    if (multiple && option.value !== ALL) {
      onChange(
        chosen.has(option.value)
          ? values.filter((value) => value !== option.value)
          : [...values, option.value]
      );
      return;
    }

    close();
    if (!chosen.has(option.value)) {
      onChange(option.value === ALL ? [] : [option.value]);
    }
  }

  function move(step: number) {
    if (matches.length === 0) {
      return;
    }
    setActiveIndex((active + step + matches.length) % matches.length);
  }

  function onTriggerKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      toggle();
    }
  }

  function onFilterKeyDown(event: KeyboardEvent) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        move(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        move(-1);
        break;
      case "Home":
        event.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
        event.preventDefault();
        setActiveIndex(matches.length - 1);
        break;
      case "Enter":
        event.preventDefault();
        select(matches[active]);
        break;
      case "Escape":
        event.preventDefault();
        close();
        break;
      case "Tab":
        setExpanded(false);
        break;
    }
  }

  const text = selected.map((option) => option.label).join(", ");

  return (
    <div ref={rootRef} class="flex min-w-0 items-center gap-1.5">
      <span id={labelId} class="shrink-0 @max-2xl/header:hidden">
        {label}:
      </span>
      <div class="relative min-w-0">
        <button
          ref={triggerRef}
          type="button"
          class={`flex h-6 w-full cursor-pointer items-center gap-1 rounded-sm bg-dropdown pr-1 pl-2 text-dropdown-fg outline-1 outline-dropdown-border focus-visible:outline-focus disabled:cursor-default disabled:opacity-60 ${className ?? ""}`}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          aria-labelledby={`${labelId} ${valueId}`}
          title={text}
          onClick={toggle}
          onKeyDown={onTriggerKeyDown}
        >
          <span
            id={valueId}
            class={`min-w-0 flex-1 truncate text-left ${text === "" ? "text-muted" : ""}`}
          >
            {text === "" ? placeholder : text}
          </span>
          <Icon class="shrink-0">
            <path d="M7.976 10.072L12.333 5.715L12.953 6.333L8.284 11H7.666L3 6.333L3.619 5.715L7.976 10.072Z" />
          </Icon>
        </button>
        {open && (
          <div
            class={`absolute z-10 flex w-max min-w-full max-w-96 flex-col rounded-md border border-line bg-menu text-menu-fg shadow-md ${
              place.up ? "bottom-full mb-1" : "top-full mt-1"
            } ${place.right ? "right-0" : "left-0"}`}
            style={`max-height: ${place.room}px`}
          >
            <input
              ref={inputRef}
              type="text"
              role="combobox"
              class="m-1 rounded-sm bg-input px-2 py-1 text-input-fg outline-1 outline-line focus:outline-focus"
              placeholder={window.l10n.filterPlaceholder.replace("{0}", label)}
              value={query}
              aria-expanded={true}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={matches.length > 0 ? `${id}-option-${active}` : undefined}
              onInput={(e) => {
                setQuery(e.currentTarget.value);
                setActiveIndex(0);
              }}
              onKeyDown={onFilterKeyDown}
            />
            {matches.length === 0 ? (
              <div class="px-3 py-1 italic">{window.l10n.noResultsFound}</div>
            ) : (
              <ul
                ref={listRef}
                id={listId}
                role="listbox"
                aria-labelledby={labelId}
                aria-multiselectable={multiple}
                class="min-h-0 overflow-y-auto py-1"
              >
                {matches.map((option, index) => (
                  <li
                    key={option.value}
                    id={`${id}-option-${index}`}
                    role="option"
                    aria-selected={chosen.has(option.value)}
                    data-active={index === active}
                    title={option.value === option.label ? undefined : option.value}
                    class={`flex cursor-pointer items-center gap-1.5 px-2 py-0.75 ${
                      index === active ? "bg-menu-active text-menu-active-fg" : ""
                    }`}
                    onPointerMove={() => setActiveIndex(index)}
                    onClick={() => select(option)}
                  >
                    <LineIcon
                      name="check"
                      class={`size-3.5 shrink-0 ${chosen.has(option.value) ? "" : "opacity-0"}`}
                    />
                    <span class="truncate">{option.label}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
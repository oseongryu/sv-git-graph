import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";

import { LineIcon } from "./LineIcon";

export const ROW_CLASS = "group/row flex h-5.5 items-center gap-1 pr-2";
export const ROW_BUTTON_CLASS =
  "flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left whitespace-nowrap outline-none focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-focus";
export const ROW_TOOLS_CLASS = "hidden shrink-0 group-focus-within/row:flex group-hover/row:flex";

type SectionProps = {
  title: string;
  count?: number;
  /** 줄에 손을 올리거나 초점이 오면 나오는 단추들 */
  tools?: ComponentChildren;
  /** 주지 않으면 펼친 채로 시작해 스스로 기억한다 */
  open?: boolean;
  onToggle?: () => void;
  /** 제목 단추에 더 붙이는 속성 */
  row?: Record<`data-${string}`, boolean>;
  children: ComponentChildren;
};

/** 제목을 눌러 접고 펴는 묶음. 내용은 `li` 로 준다 */
export function Section({
  title,
  count,
  tools,
  open: given,
  onToggle,
  row,
  children
}: SectionProps) {
  const [own, setOwn] = useState(true);
  const open = given ?? own;
  return (
    <section aria-label={title}>
      <div class={`${ROW_CLASS} sticky top-0 z-1 bg-tabs hover:bg-btn-hover`}>
        <button
          type="button"
          {...row}
          aria-expanded={open}
          class={`${ROW_BUTTON_CLASS} pl-1 font-semibold`}
          onClick={onToggle ?? (() => setOwn(!own))}
        >
          <LineIcon name={open ? "down" : "right"} class="size-3 shrink-0" />
          <span class="truncate">{title}</span>
        </button>
        <span class={ROW_TOOLS_CLASS}>{tools}</span>
        {count !== undefined && (
          <span class="min-w-4.5 shrink-0 rounded-full bg-btn-hover px-1.5 text-center text-xs leading-4.5">
            {count}
          </span>
        )}
      </div>
      {open && <ul class="list-none">{children}</ul>}
    </section>
  );
}
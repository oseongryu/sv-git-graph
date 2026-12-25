import type { ComponentProps } from "preact";

import { Icon } from "./Icons";

type CheckboxProps = Omit<ComponentProps<"input">, "class" | "type" | "children"> & {
  /** 비어 있으면 상자만 그린다. 그때는 이름을 `aria-label` 이나 바깥의 `label` 로 준다 */
  label: string;
};

const MARK_CLASS = "pointer-events-none absolute size-3.5 text-checkbox-check opacity-0";

export function Checkbox({ label, ...props }: CheckboxProps) {
  return (
    <label class="flex cursor-pointer items-center gap-2 whitespace-nowrap select-none has-disabled:cursor-not-allowed has-disabled:opacity-60">
      <span class="relative flex size-4 shrink-0 items-center justify-center">
        <input
          type="checkbox"
          class="peer size-4 cursor-pointer appearance-none rounded-sm bg-checkbox outline-1 outline-checkbox-border checked:bg-checkbox-checked checked:outline-checkbox-checked indeterminate:bg-checkbox-checked indeterminate:outline-checkbox-checked focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus disabled:cursor-not-allowed"
          {...props}
        />
        <Icon class={`${MARK_CLASS} peer-checked:opacity-100 peer-indeterminate:opacity-0`}>
          <path d="M14.431 3.323L5.961 11.793L1.568 7.400L2.280 6.688L5.961 10.369L13.719 2.611L14.431 3.323Z" />
        </Icon>
        <Icon class={`${MARK_CLASS} peer-indeterminate:opacity-100`}>
          <path d="M3 7.5h10v1H3z" />
        </Icon>
      </span>
      {label !== "" && <span class="@max-2xl/header:hidden">{label}</span>}
    </label>
  );
}
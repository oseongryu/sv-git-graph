import type { ComponentChildren, ComponentProps } from "preact";

type IconButtonProps = Omit<ComponentProps<"button">, "class" | "title"> & {
  title: string;
  pressed?: boolean;
  children: ComponentChildren;
};

export function IconButton({ title, pressed, children, ...props }: IconButtonProps) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={pressed}
      class={`inline-flex h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center gap-0.5 rounded-sm px-1 not-disabled:hover:bg-btn-hover focus-visible:outline-1 focus-visible:outline-focus disabled:cursor-default disabled:opacity-40 ${
        pressed ? "bg-btn-hover outline-1 outline-focus" : ""
      }`}
      {...props}
    >
      {children}
    </button>
  );
}
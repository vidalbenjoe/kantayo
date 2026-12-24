"use client";

import { useId, type ComponentProps, type ReactNode } from "react";

export function Choice({
  label,
  hint,
  children,
  ...props
}: { label: string; hint?: string; children: ReactNode } & Omit<
  ComponentProps<"select">,
  "id" | "className"
>) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <select
        {...props}
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="min-h-12 rounded-pane border border-line bg-gabi-surface px-3"
      >
        {children}
      </select>
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-ulap">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Problem({ children }: { children: string }) {
  return children ? (
    <p role="alert" className="font-semibold text-gumamela">
      {children}
    </p>
  ) : null;
}

"use client";

import { Switch } from "@base-ui/react/switch";
import { useId } from "react";

type SwitchFieldProps = {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
};

export function SwitchField({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: SwitchFieldProps) {
  const id = useId();
  return (
    <div className="flex min-h-12 items-center justify-between gap-4">
      <div>
        <p id={id} className="font-semibold">
          {label}
        </p>
        <p id={`${id}-hint`} className="text-sm text-ulap">
          {hint}
        </p>
      </div>
      <Switch.Root
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
        aria-labelledby={id}
        aria-describedby={`${id}-hint`}
        className="flex h-12 w-20 shrink-0 cursor-pointer items-center rounded-pane border border-line bg-gabi p-1.5 transition-colors data-checked:border-mangga data-checked:bg-mangga data-disabled:opacity-50"
      >
        <Switch.Thumb className="size-8 rounded-pane bg-ulap transition-transform duration-150 data-checked:translate-x-8 data-checked:bg-gabi" />
      </Switch.Root>
    </div>
  );
}

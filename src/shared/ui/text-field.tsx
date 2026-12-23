import { useId, type ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";

type TextFieldProps = ComponentProps<"input"> & {
  label: string;
  hint?: string;
  error?: string;
};

export function TextField({
  label,
  hint,
  error,
  className,
  id,
  ...props
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const noteId = `${inputId}-note`;
  const note = error ?? hint;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={inputId} className="font-semibold">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? noteId : undefined}
        className="min-h-12 rounded-pane border border-line bg-gabi-surface px-4 text-base text-kapis placeholder:text-ulap aria-invalid:border-2 aria-invalid:border-gumamela"
        {...props}
      />
      {/* Always present, so screen readers announce an error when it appears. */}
      <p
        id={noteId}
        role="status"
        className={cn("text-sm", error ? "text-gumamela" : "text-ulap")}
      >
        {note}
      </p>
    </div>
  );
}

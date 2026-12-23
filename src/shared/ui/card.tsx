import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";

/** A capiz pane. `lit` marks it as reserved or active. */
export function Card({
  lit = false,
  className,
  ...props
}: ComponentProps<"div"> & { lit?: boolean }) {
  return (
    <div
      className={cn(
        "rounded-pane border bg-gabi-surface p-4",
        lit ? "border-mangga bg-gabi-raised" : "border-gabi-raised",
        className,
      )}
      {...props}
    />
  );
}

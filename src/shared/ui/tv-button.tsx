import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";

/**
 * Button for the TV, used inside TvFocusArea. It styles `focus`, not
 * `focus-visible`, because a viewer must always see where they are.
 */
export function TvButton({
  primary = false,
  className,
  ...props
}: ComponentProps<"button"> & { primary?: boolean }) {
  return (
    <button
      type="button"
      data-tv-item
      className={cn(
        "rounded-pane px-[2vw] py-[1vw] text-tv-body font-semibold transition-transform duration-150 focus:scale-105 focus:outline-6 focus:outline-offset-4 focus:outline-mangga disabled:opacity-50",
        primary
          ? "bg-mangga text-gabi"
          : "border-2 border-line bg-gabi-raised text-kapis",
        className,
      )}
      {...props}
    />
  );
}

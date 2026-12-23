"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { pickNext, type Direction } from "@/shared/lib/spatial-nav";

const directions: Record<string, Direction> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

/**
 * Lets a TV remote move between the TvButtons inside. One of them is always
 * focused: the first on arrival, and again if focus is ever lost.
 */
export function TvFocusArea({
  children,
  onBack,
  className,
}: {
  children: ReactNode;
  onBack?: () => void;
  className?: string;
}) {
  const area = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const items = () =>
      Array.from(
        area.current?.querySelectorAll<HTMLElement>(
          "[data-tv-item]:not([disabled])",
        ) ?? [],
      );

    if (!area.current?.contains(document.activeElement)) items()[0]?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" || event.key === "GoBack") {
        if (onBack) {
          event.preventDefault();
          onBack();
        }
        return;
      }
      const direction = directions[event.key];
      if (!direction) return;
      event.preventDefault();

      const all = items();
      const current = all.find((item) => item === document.activeElement);
      if (!current) {
        all[0]?.focus();
        return;
      }
      const others = all.filter((item) => item !== current);
      const next = pickNext(
        current.getBoundingClientRect(),
        others.map((item) => item.getBoundingClientRect()),
        direction,
      );
      others[next]?.focus();
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onBack]);

  return (
    <div ref={area} className={className}>
      {children}
    </div>
  );
}

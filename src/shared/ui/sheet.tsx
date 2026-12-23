"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Button } from "./button";

type SheetProps = {
  trigger: ReactElement;
  title: string;
  description?: string;
  children: ReactNode;
};

/** Slides up from the bottom, within reach of a thumb. */
export function Sheet({ trigger, title, description, children }: SheetProps) {
  return (
    <Dialog.Root>
      <Dialog.Trigger render={trigger} />
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-scrim transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[85dvh] max-w-xl flex-col gap-4 overflow-y-auto rounded-t-sheet border-t border-line bg-gabi-surface p-6 transition-transform duration-300 data-ending-style:translate-y-full data-starting-style:translate-y-full">
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="font-display text-2xl font-bold">
                {title}
              </Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-1 text-ulap">
                  {description}
                </Dialog.Description>
              ) : null}
            </div>
            <Dialog.Close
              render={<Button variant="ghost" size="icon" aria-label="Close" />}
            >
              <X aria-hidden />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

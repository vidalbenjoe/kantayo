import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { Button } from "./button";
import { Sheet } from "./sheet";
import { TextField } from "./text-field";
import { TvButton } from "./tv-button";
import { TvFocusArea } from "./tv-focus-area";

test("a disabled button does nothing", async () => {
  const onClick = vi.fn();
  render(
    <Button disabled onClick={onClick}>
      Reserve
    </Button>,
  );
  await userEvent.click(screen.getByRole("button", { name: "Reserve" }));
  expect(onClick).not.toHaveBeenCalled();
});

test("a field ties its label and error to the input", () => {
  render(<TextField label="Your name" error="Please enter a name." />);
  const input = screen.getByLabelText("Your name");
  expect(input).toBeInvalid();
  expect(input).toHaveAccessibleDescription("Please enter a name.");
});

test("a sheet takes focus, closes with Escape and gives focus back", async () => {
  const user = userEvent.setup();
  render(
    <Sheet trigger={<Button>Open</Button>} title="Room settings">
      <Button>Save</Button>
    </Sheet>,
  );
  const trigger = screen.getByRole("button", { name: "Open" });
  await user.click(trigger);
  const dialog = await screen.findByRole("dialog", { name: "Room settings" });
  await vi.waitFor(() =>
    expect(dialog).toContainElement(document.activeElement as HTMLElement),
  );
  await user.keyboard("{Escape}");
  await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await vi.waitFor(() => expect(trigger).toHaveFocus());
});

// jsdom has no layout, so give each item a place in a column.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      const row = Number(this.dataset.row ?? 0);
      return DOMRect.fromRect({ x: 0, y: row * 100, width: 200, height: 80 });
    },
  );
});

test("a TV remote moves focus, skips disabled items and never loses it", async () => {
  const user = userEvent.setup();
  const onBack = vi.fn();
  render(
    <TvFocusArea onBack={onBack}>
      <TvButton data-row={0}>Start</TvButton>
      <TvButton data-row={1} disabled>
        Unavailable
      </TvButton>
      <TvButton data-row={2}>Settings</TvButton>
    </TvFocusArea>,
  );
  const start = screen.getByRole("button", { name: "Start" });
  const settings = screen.getByRole("button", { name: "Settings" });

  expect(start).toHaveFocus();
  await user.keyboard("{ArrowDown}");
  expect(settings).toHaveFocus();
  await user.keyboard("{ArrowDown}");
  expect(settings).toHaveFocus();

  settings.blur();
  await user.keyboard("{ArrowUp}");
  expect(start).toHaveFocus();

  await user.keyboard("{Escape}");
  expect(onBack).toHaveBeenCalledOnce();
});

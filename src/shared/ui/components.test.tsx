import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { Button } from "./button";
import { Sheet } from "./sheet";
import { TextField } from "./text-field";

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

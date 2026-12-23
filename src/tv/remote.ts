import { pickNext, type Direction } from "@/shared/lib/spatial-nav";

const arrows: Record<string, Direction> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};
// Samsung sends 10009 for Back, LG sends 461.
const backCodes = [10009, 461];

const buttons = () =>
  Array.from(document.querySelectorAll<HTMLElement>("button")).filter(
    (button) => !(button as HTMLButtonElement).disabled,
  );

export function focusFirst() {
  buttons()[0]?.focus();
}

/** Arrow keys move between buttons. Pointer remotes simply click. */
export function listenToRemote(onBack: () => void) {
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" || backCodes.includes(event.keyCode)) {
      event.preventDefault();
      onBack();
      return;
    }
    const direction = arrows[event.key];
    if (!direction) return;
    event.preventDefault();

    const all = buttons();
    const current = all.find((item) => item === document.activeElement);
    if (!current) return focusFirst();
    const others = all.filter((item) => item !== current);
    const next = pickNext(
      current.getBoundingClientRect(),
      others.map((item) => item.getBoundingClientRect()),
      direction,
    );
    others[next]?.focus();
  });
}

import qrcode from "qrcode-generator";

type Child = Node | string;

/** Makes an element. Text is always set as text, never as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  ...children: Child[]
) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  for (const child of children) {
    element.appendChild(
      typeof child === "string" ? document.createTextNode(child) : child,
    );
  }
  return element;
}

export function button(label: string, onPress: () => unknown, className = "") {
  const element = h("button", className, label);
  element.type = "button";
  element.onclick = () => {
    // One press, one action: ignore more presses until it has finished.
    if (element.disabled) return;
    const result = onPress();
    if (result instanceof Promise) {
      element.disabled = true;
      void result.finally(() => {
        element.disabled = false;
        if (element.isConnected) element.focus();
      });
    }
  };
  return element;
}

const svg = "http://www.w3.org/2000/svg";

/** A QR code with the four-module quiet border that scanners need. */
export function qrCode(text: string, label: string) {
  const code = qrcode(0, "M");
  code.addData(text);
  code.make();
  const size = code.getModuleCount();
  let path = "";
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      if (code.isDark(row, column)) path += `M${column + 4} ${row + 4}h1v1h-1z`;
    }
  }
  const image = document.createElementNS(svg, "svg");
  image.setAttribute("viewBox", `0 0 ${size + 8} ${size + 8}`);
  image.setAttribute("shape-rendering", "crispEdges");
  image.setAttribute("class", "qr");
  image.setAttribute("role", "img");
  image.setAttribute("aria-label", label);
  const dark = document.createElementNS(svg, "path");
  dark.setAttribute("d", path);
  dark.setAttribute("fill", "#0b1220");
  image.appendChild(dark);
  return image;
}

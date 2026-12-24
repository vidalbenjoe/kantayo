import qrcode from "qrcode-generator";
import { cn } from "@/shared/lib/cn";

/** With the four-module quiet border that scanners need. */
export function QrCode({
  text,
  label,
  className,
}: {
  text: string;
  label: string;
  className?: string;
}) {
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
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size + 8} ${size + 8}`}
      shapeRendering="crispEdges"
      className={cn("rounded-pane bg-kapis text-gabi", className)}
    >
      <path d={path} fill="currentColor" />
    </svg>
  );
}

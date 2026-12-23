import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Kantayo", template: "%s · Kantayo" },
  description:
    "Kanta tayo, kahit saan. Karaoke on your TV, songbook on your phone.",
};

export const viewport: Viewport = { themeColor: "#0b1220" };

// Browsers without CSS cascade layers (before Chromium 99) show these pages
// without any styling. The TV player supports older engines, so send TVs there
// and everyone else to a plain page. Old syntax only: see ADR-0014.
const redirectOldBrowsers = `if(!("CSSLayerBlockRule" in window))location.replace(/TV|Tizen|Web0S|webOS|BRAVIA|AFT/.test(navigator.userAgent)?"/tv":"/unsupported.html")`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: redirectOldBrowsers }} />
      </head>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}

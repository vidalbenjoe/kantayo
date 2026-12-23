import boundaries from "eslint-plugin-boundaries";

// Enforces docs/system-architecture.md section 4. Proven by
// tests/architecture/boundaries.test.ts, which runs it on a sample tree.
export function boundariesConfig(rootPath) {
  const own = (type) => ({
    to: {
      element: {
        type,
        captured: { feature: "{{ from.element.captured.feature }}" },
      },
    },
  });
  const to = (...types) => ({ to: { element: { types } } });

  return {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { boundaries },
    settings: {
      "boundaries/root-path": rootPath,
      "import/resolver": {
        typescript: { project: `${rootPath}/tsconfig.json` },
      },
      "boundaries/elements": [
        {
          type: "feature-domain",
          pattern: "src/features/*/domain",
          capture: ["feature"],
        },
        {
          type: "feature-server",
          pattern: "src/features/*/server",
          capture: ["feature"],
        },
        {
          type: "feature-ui",
          pattern: "src/features/*/ui",
          capture: ["feature"],
        },
        { type: "feature", pattern: "src/features/*", capture: ["feature"] },
        { type: "shared-ui", pattern: "src/shared/ui" },
        { type: "contracts", pattern: "src/shared/contracts" },
        { type: "shared-lib", pattern: "src/shared/lib" },
        { type: "client", pattern: "src/shared/client" },
        { type: "tv", pattern: "src/tv" },
        { type: "server", pattern: "src/server" },
        { type: "app", pattern: "src/app" },
      ],
    },
    rules: {
      "boundaries/dependencies": [
        "error",
        {
          default: "disallow",
          message:
            "Import not allowed here. See docs/system-architecture.md section 4.",
          policies: [
            // Packages are allowed, except where restricted below.
            { allow: { to: { module: { origin: ["external", "core"] } } } },
            {
              from: { element: { type: "app" } },
              allow: to(
                "app",
                "feature",
                "shared-ui",
                "contracts",
                "shared-lib",
                "server",
              ),
            },
            {
              from: { element: { type: "feature" } },
              allow: [
                own("feature-domain"),
                own("feature-server"),
                own("feature-ui"),
              ],
            },
            {
              from: { element: { type: "feature-domain" } },
              allow: [own("feature-domain"), to("contracts", "shared-lib")],
            },
            {
              from: { element: { type: "feature-server" } },
              allow: [
                own("feature-server"),
                own("feature-domain"),
                to("feature", "contracts", "shared-lib", "server"),
              ],
            },
            {
              from: { element: { type: "feature-ui" } },
              allow: [
                own("feature-ui"),
                own("feature-domain"),
                to("feature", "contracts", "shared-lib", "shared-ui"),
              ],
            },
            {
              from: { element: { type: "feature-ui" } },
              allow: to("client"),
            },
            {
              from: { element: { type: "client" } },
              allow: to("client", "contracts", "shared-lib"),
            },
            // The TV player is a separate page for old browsers. It shares rules
            // and contracts with the app, never React components.
            {
              from: { element: { type: "tv" } },
              allow: to(
                "tv",
                "feature-domain",
                "contracts",
                "shared-lib",
                "client",
              ),
            },
            {
              from: { element: { type: "shared-ui" } },
              allow: to("shared-ui", "shared-lib"),
            },
            {
              from: { element: { type: "contracts" } },
              allow: to("contracts", "shared-lib"),
            },
            {
              from: { element: { type: "shared-lib" } },
              allow: to("shared-lib"),
            },
            {
              from: { element: { type: "server" } },
              allow: to("server", "contracts", "shared-lib"),
            },
          ],
        },
      ],
    },
  };
}

// domain/ holds pure rules: no React, framework or database packages.
export const pureDomainConfig = {
  files: ["src/features/*/domain/**/*.{ts,tsx}"],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          {
            group: [
              "react",
              "react-dom",
              "react/*",
              "next",
              "next/*",
              "@supabase/*",
              "server-only",
              "node:*",
            ],
            message: "domain/ must stay pure: no React, framework or I/O.",
          },
        ],
      },
    ],
  },
};

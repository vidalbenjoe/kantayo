// @vitest-environment node
import path from "node:path";
import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { expect, test } from "vitest";
import {
  boundariesConfig,
  pureDomainConfig,
} from "../../eslint.boundaries.mjs";

const root = path.join(import.meta.dirname, "fixtures");
const eslint = new ESLint({
  cwd: root,
  overrideConfigFile: true,
  overrideConfig: [
    { files: ["**/*.ts"], languageOptions: { parser: tseslint.parser } },
    boundariesConfig(root),
    pureDomainConfig,
  ] as ESLint.Options["overrideConfig"],
});

async function problems(file: string, source: string) {
  const [result] = await eslint.lintText(
    `import { value } from "${source}";\nexport const used = value;\n`,
    { filePath: path.join(root, "src", file) },
  );
  return result?.messages.map((m) => m.ruleId) ?? [];
}

test.each([
  ["features/alpha/ui/view.ts", "@/features/beta"],
  ["features/alpha/ui/view.ts", "../domain/rules"],
  ["features/alpha/ui/view.ts", "@/shared/ui/button"],
  ["features/alpha/server/use-case.ts", "@/server/database"],
  ["features/alpha/server/use-case.ts", "@/features/beta"],
  ["features/alpha/domain/rules.ts", "@/shared/lib/text"],
  ["features/alpha/index.ts", "./domain/rules"],
  ["app/page.ts", "@/features/alpha"],
  ["features/alpha/ui/view.ts", "@/shared/client/api"],
  ["tv/main.ts", "@/shared/client/api"],
  ["tv/main.ts", "@/features/alpha/domain/rules"],
  ["features/alpha/ui/view.ts", "react"],
])("%s may import %s", async (file, source) => {
  expect(await problems(file, source)).toEqual([]);
});

test.each([
  ["features/alpha/ui/view.ts", "@/features/beta/ui/view"],
  ["features/alpha/ui/view.ts", "../../beta/domain/rules"],
  ["features/alpha/server/use-case.ts", "@/features/beta/server/use-case"],
  ["features/alpha/ui/view.ts", "../server/use-case"],
  ["features/alpha/ui/view.ts", "@/server/database"],
  ["features/alpha/domain/rules.ts", "../ui/view"],
  ["features/alpha/domain/rules.ts", "@/features/beta"],
  ["shared/ui/button.ts", "@/features/alpha"],
  ["shared/lib/text.ts", "@/shared/ui/button"],
  ["app/page.ts", "@/features/alpha/domain/rules"],
  ["tv/main.ts", "@/features/alpha"],
  ["tv/main.ts", "@/shared/ui/button"],
  ["tv/main.ts", "@/server/database"],
  ["shared/client/api.ts", "@/server/database"],
])("%s may not import %s", async (file, source) => {
  expect(await problems(file, source)).toContain("boundaries/dependencies");
});

test.each(["react", "next/navigation", "@supabase/supabase-js", "node:fs"])(
  "domain code may not import %s",
  async (source) => {
    expect(await problems("features/alpha/domain/rules.ts", source)).toContain(
      "no-restricted-imports",
    );
  },
);

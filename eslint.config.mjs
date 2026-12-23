import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { defineConfig, globalIgnores } from "eslint/config";
import { boundariesConfig, pureDomainConfig } from "./eslint.boundaries.mjs";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  boundariesConfig(import.meta.dirname),
  pureDomainConfig,
  globalIgnores([
    ".next/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
    "tests/architecture/fixtures/**",
    "supabase/.temp/**",
    "tools/tv-proof/dist/**",
    "public/tv/**",
  ]),
]);

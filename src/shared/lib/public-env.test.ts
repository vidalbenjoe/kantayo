// @vitest-environment node
import { expect, test } from "vitest";
import { parseEnv, publicEnvSchema } from "./public-env";

const valid = {
  NEXT_PUBLIC_APP_URL: "http://localhost:3200",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:55321",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
};

test("accepts a complete environment", () => {
  expect(parseEnv(publicEnvSchema, valid)).toEqual(valid);
});

test("names what is missing", () => {
  expect(() =>
    parseEnv(publicEnvSchema, { ...valid, NEXT_PUBLIC_APP_URL: undefined }),
  ).toThrow("NEXT_PUBLIC_APP_URL");
});

test("rejects a secret key in the public slot without printing it", () => {
  const read = () =>
    parseEnv(publicEnvSchema, {
      ...valid,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_oops",
    });
  expect(read).toThrow("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  expect(read).not.toThrow("sb_secret_oops");
});

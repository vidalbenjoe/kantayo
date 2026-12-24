import { expect, test } from "vitest";
import { namedAddress } from "./named-address";

test("a number at home gets a name", () => {
  expect(namedAddress(new URL("http://192.168.100.4:3200/tv"))).toBe(
    "http://192-168-100-4.sslip.io:3200/tv",
  );
});

test.each([
  "http://localhost:3200/tv",
  "http://127.0.0.1:3200/tv",
  "http://192-168-100-4.sslip.io:3200/tv",
  "https://kantayo.example/tv",
])("%s stays as it is", (address) => {
  expect(namedAddress(new URL(address))).toBeNull();
});

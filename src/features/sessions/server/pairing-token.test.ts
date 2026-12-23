// @vitest-environment node
import { expect, test, vi } from "vitest";
import { createPairingToken, readPairingToken } from "./pairing-token";

vi.mock("server-only", () => ({}));

const secret = "a".repeat(32);
const sessionId = "3f2b8c1e-9d4a-4f6b-8e2c-1a5d7c9b0e3f";
const token = createPairingToken("room", sessionId, 7, secret);

test("reads back what it signed", () => {
  expect(readPairingToken("room", token, secret)).toEqual({
    sessionId,
    version: 7,
  });
});

test("a room code never works as a host code", () => {
  expect(readPairingToken("host", token, secret)).toBeNull();
});

test("changing any byte breaks it", () => {
  const bytes = Buffer.from(token, "base64url");
  for (let at = 0; at < bytes.length; at++) {
    const changed = Buffer.from(bytes);
    changed[at]! ^= 1;
    expect(
      readPairingToken("room", changed.toString("base64url"), secret),
    ).toBeNull();
  }
});

test.each(["", "abc", token.slice(0, -4), `${token}AAAA`])(
  "rejects a token of the wrong length",
  (bad) => expect(readPairingToken("room", bad, secret)).toBeNull(),
);

test("another secret does not accept it", () => {
  expect(readPairingToken("room", token, "b".repeat(32))).toBeNull();
});

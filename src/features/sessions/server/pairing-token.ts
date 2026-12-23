import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * QR codes hold a signed room id and version. Nothing is stored: the TV can show
 * the same code after a refresh, and raising the version cancels every old one.
 *
 * Layout: kind (1 byte), room id (16), version (4), signature (16).
 */
export type TokenKind = "room" | "host";

const kinds: Record<TokenKind, number> = { room: 1, host: 2 };
const bodyLength = 21;
const signatureLength = 16;

function sign(body: Buffer, secret: string) {
  return createHmac("sha256", secret)
    .update("pairing:")
    .update(body)
    .digest()
    .subarray(0, signatureLength);
}

export function createPairingToken(
  kind: TokenKind,
  sessionId: string,
  version: number,
  secret: string,
) {
  const body = Buffer.alloc(bodyLength);
  body.writeUInt8(kinds[kind], 0);
  body.write(sessionId.replaceAll("-", ""), 1, "hex");
  body.writeUInt32BE(version, 17);
  return Buffer.concat([body, sign(body, secret)]).toString("base64url");
}

/** The room and version inside a token, or null if it is not genuine. */
export function readPairingToken(
  kind: TokenKind,
  token: string,
  secret: string,
) {
  const bytes = Buffer.from(token, "base64url");
  if (bytes.length !== bodyLength + signatureLength) return null;
  const body = bytes.subarray(0, bodyLength);
  if (!timingSafeEqual(bytes.subarray(bodyLength), sign(body, secret))) {
    return null;
  }
  if (body.readUInt8(0) !== kinds[kind]) return null;
  const hex = body.toString("hex", 1, 17);
  return {
    sessionId: hex.replace(
      /^(.{8})(.{4})(.{4})(.{4})(.{12})$/,
      "$1-$2-$3-$4-$5",
    ),
    version: body.readUInt32BE(17),
  };
}

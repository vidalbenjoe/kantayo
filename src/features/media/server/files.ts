import "server-only";
import { ApiError } from "@/server/api";
import { getDatabase } from "@/server/supabase";
import { isReally, sniffLength } from "../domain/sniff";
import { toPublicUrl } from "./providers";

const files = () => getDatabase().storage.from("media");

/** An address to which a browser may send exactly this one file. */
export async function createUploadUrl(path: string) {
  const { data, error } = await files().createSignedUploadUrl(path);
  if (error) throw new Error(`Storage: ${error.message}`);
  return toPublicUrl(data.signedUrl);
}

/**
 * Looks into a file that has arrived. One that is not what it claims is deleted.
 * Returns its real size.
 */
export async function inspectUpload(path: string, mimeType: string) {
  const { data: info } = await files().info(path);
  const { data: link } = await files().createSignedUrl(path, 60);
  if (!info?.size || !link) throw new ApiError("NOT_FOUND");
  // Only the beginning: the file itself never passes through our server.
  const answer = await fetch(link.signedUrl, {
    headers: { range: `bytes=0-${sniffLength - 1}` },
    cache: "no-store",
  });
  const bytes = new Uint8Array(await answer.arrayBuffer());
  if (!answer.ok || !isReally(mimeType, bytes)) {
    await files().remove([path]);
    throw new ApiError("WRONG_FILE");
  }
  return info.size;
}

/** A file that nothing uses any more. Failing to delete it harms nobody. */
export async function removeFile(path: string) {
  await files().remove([path]);
}

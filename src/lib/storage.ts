import "server-only";
import { put } from "@vercel/blob";

export const LOGO_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};
export const MAX_LOGO_BYTES = 512 * 1024;

/**
 * Store a logo. Uses Vercel Blob when BLOB_READ_WRITE_TOKEN is set; otherwise
 * stores it inline as a data URL so it works on any host without a writable disk.
 */
export async function storeLogo(file: File): Promise<string> {
  const ext = LOGO_TYPES[file.type];
  if (!ext) throw new Error("Logo must be PNG, JPG, WebP or GIF");
  if (file.size > MAX_LOGO_BYTES) throw new Error("Logo must be 512 KB or smaller");
  const bytes = Buffer.from(await file.arrayBuffer());

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`logos/logo-${Date.now()}.${ext}`, bytes, {
      access: "public",
      contentType: file.type,
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
    return blob.url;
  }
  return `data:${file.type};base64,${bytes.toString("base64")}`;
}

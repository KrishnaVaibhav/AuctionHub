import { supabase } from "./supabase";
// The compressor's own build, served from this site: its web worker loads the
// library from here instead of a public CDN (works offline and under our CSP).
import compressorScript from "browser-image-compression/dist/browser-image-compression.js?url";

export const MAX_IMAGE_BYTES = 20 * 1024 * 1024; // before compression
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export type Bucket = "lot-media" | "auction-branding" | "avatars";

export function publicUrl(bucket: Bucket, path: string): string {
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

/**
 * Single entry point for uploads. Images are resized to WebP in the browser
 * (Supabase free tier has no image transforms). To move storage to R2 or
 * Cloudinary later, change only this file.
 */
export async function uploadMedia(
  bucket: Bucket,
  folder: string,
  file: File,
  opts: { maxSide?: number; maxMB?: number; thumbSide?: number } = {},
): Promise<{ path: string; kind: "image" | "video"; url: string; thumbPath: string | null; thumbUrl: string | null }> {
  const isImage = file.type.startsWith("image/");
  const isVideo = file.type.startsWith("video/");
  if (!isImage && !isVideo) throw new Error("Only images and videos are allowed");
  if (isVideo && bucket !== "lot-media") throw new Error("Videos are only allowed on lots");
  if (isImage && file.size > MAX_IMAGE_BYTES) throw new Error("Image is too large (max 20 MB)");
  if (isVideo && file.size > MAX_VIDEO_BYTES) throw new Error("Video is too large (max 50 MB)");

  let body: Blob = file;
  let thumb: Blob | null = null;
  let ext = file.name.split(".").pop()?.toLowerCase() || "bin";
  let contentType = file.type;

  if (isImage && file.type !== "image/gif" && file.type !== "image/svg+xml") {
    // Loaded on the first upload only: most visitors never upload anything.
    const { default: imageCompression } = await import("browser-image-compression");
    body = await imageCompression(file, {
      maxWidthOrHeight: opts.maxSide ?? 1600,
      maxSizeMB: opts.maxMB ?? 0.4,
      fileType: "image/webp",
      useWebWorker: true,
      // The worker runs from a blob: URL, so it needs an absolute address.
      libURL: new URL(compressorScript, window.location.href).href,
    });
    // A small copy for lists (cards, grids, strips): about a tenth of the bytes.
    if (opts.thumbSide) {
      thumb = await imageCompression(file, {
        maxWidthOrHeight: opts.thumbSide,
        maxSizeMB: 0.05,
        fileType: "image/webp",
        useWebWorker: true,
        libURL: new URL(compressorScript, window.location.href).href,
      });
    }
    ext = "webp";
    contentType = "image/webp";
  }

  const name = `${folder}/${crypto.randomUUID()}`;
  const path = `${name}.${ext}`;
  const put = (key: string, blob: Blob) => supabase.storage.from(bucket).upload(key, blob, { contentType, cacheControl: "31536000", upsert: false });
  const { error } = await put(path, body);
  if (error) throw error;
  let thumbPath: string | null = null;
  if (thumb) {
    // Best effort: without a thumbnail, lists show the full photo.
    const { error: thumbError } = await put(`${name}.thumb.webp`, thumb);
    if (!thumbError) thumbPath = `${name}.thumb.webp`;
  }
  return {
    path,
    kind: isVideo ? "video" : "image",
    url: publicUrl(bucket, path),
    thumbPath,
    thumbUrl: thumbPath ? publicUrl(bucket, thumbPath) : null,
  };
}

/** Delete stored files; empty entries (a photo without a thumbnail) are skipped. */
export async function deleteMedia(bucket: Bucket, ...paths: (string | null | undefined)[]): Promise<void> {
  const keys = paths.filter((p): p is string => Boolean(p));
  if (!keys.length) return;
  const { error } = await supabase.storage.from(bucket).remove(keys);
  if (error) throw error;
}

/** The URL to show a lot photo at list size: its thumbnail when it has one. */
export function thumbUrl(m: { path: string; thumb_path?: string | null }): string {
  return publicUrl("lot-media", m.thumb_path ?? m.path);
}

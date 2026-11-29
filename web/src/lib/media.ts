import { supabase } from "./supabase";
// The compressor's own build, served from this site: its web worker loads the
// library from here instead of a public CDN (works offline and under our CSP).
import compressorScript from "browser-image-compression/dist/browser-image-compression.js?url";

export const MAX_IMAGE_BYTES = 20 * 1024 * 1024; // before compression
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export type Bucket = "lot-media" | "auction-branding" | "avatars";

/** What file pickers offer for lot media: every photo and video format (some only by extension on Windows). */
export const LOT_MEDIA_ACCEPT = "image/*,video/*,.heic,.heif,.avif,.mov,.m4v,.webm,.ogv";
export const IMAGE_ACCEPT = "image/*,.heic,.heif,.avif";

// Videos are stored as they are, so only formats browsers can play are kept.
const VIDEO_TYPES: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm", ogv: "video/ogg", ogg: "video/ogg" };
const IMAGE_EXT = /^(jpe?g|png|webp|gif|avif|bmp|heic|heif|tiff?|svg|ico)$/;
// Kept as uploaded (animation, vector); everything else becomes WebP.
const KEEP_AS_IS = new Set(["image/gif", "image/svg+xml"]);
// Upload limits per bucket for files stored unconverted (GIF, SVG).
const RAW_LIMIT: Record<Bucket, number> = { "lot-media": 50 * 1024 * 1024, "auction-branding": 5 * 1024 * 1024, avatars: 2 * 1024 * 1024 };

/** The file's type, from the browser or (when it gives none, as Windows often does for .mov or .heic) its extension. */
export function mediaType(file: File): { kind: "image" | "video" | null; type: string; ext: string } {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const type = file.type || (VIDEO_TYPES[ext] ?? (IMAGE_EXT.test(ext) ? `image/${ext === "jpg" ? "jpeg" : ext}` : ""));
  const kind = type.startsWith("image/") ? "image" : type.startsWith("video/") ? "video" : null;
  return { kind, type, ext };
}

/** Files from a drop or picker that are photos or videos (folders and documents are skipped). */
export function mediaFiles(list: FileList | File[] | null | undefined, imagesOnly = false): File[] {
  return Array.from(list ?? []).filter((f) => {
    const kind = mediaType(f).kind;
    return kind === "image" || (!imagesOnly && kind === "video");
  });
}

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
  const info = mediaType(file);
  const isImage = info.kind === "image";
  const isVideo = info.kind === "video";
  if (!isImage && !isVideo) throw new Error(`${file.name}: only photos and videos can be uploaded`);
  if (isVideo && bucket !== "lot-media") throw new Error("Videos are only allowed on lots");
  if (isVideo && !Object.values(VIDEO_TYPES).includes(info.type)) {
    throw new Error(`${file.name}: this video format can't play in browsers. Use MP4, MOV or WebM.`);
  }
  if (isImage && file.size > MAX_IMAGE_BYTES) throw new Error("Image is too large (max 20 MB)");
  if (isVideo && file.size > MAX_VIDEO_BYTES) throw new Error("Video is too large (max 50 MB)");
  // SVG stays vector only for covers; elsewhere it is drawn into a WebP like any photo.
  const keep = KEEP_AS_IS.has(info.type) && (info.type !== "image/svg+xml" || bucket === "auction-branding");
  if (isImage && keep && file.size > RAW_LIMIT[bucket]) {
    throw new Error(`${file.name} is too large (max ${RAW_LIMIT[bucket] / 1024 / 1024} MB for an animated GIF here)`);
  }

  let body: Blob = file;
  let thumb: Blob | null = null;
  let ext = isVideo ? (info.ext === "m4v" ? "mp4" : info.ext === "ogg" ? "ogv" : info.ext) || "mp4" : info.ext || "bin";
  let contentType = info.type;

  if (isImage && !keep) {
    // Loaded on the first upload only: most visitors never upload anything.
    const { default: imageCompression } = await import("browser-image-compression");
    // Any format this browser can draw (JPEG, PNG, WebP, AVIF, BMP; HEIC in Safari) becomes WebP.
    const readable = (err: unknown) =>
      new Error(`${file.name}: this browser can't read this photo format${/heic|heif|tiff?/.test(info.ext) ? ` (${info.ext.toUpperCase()})` : ""}. Save it as JPEG or PNG and try again.`, { cause: err });
    // Windows often leaves the type empty: give the compressor the one read from the extension.
    const source = file.type ? file : new File([file], file.name, { type: info.type });
    body = await imageCompression(source, {
      // Sharp on large and high-density screens; WebP keeps it around 1 MB.
      maxWidthOrHeight: opts.maxSide ?? FULL_SIDE,
      maxSizeMB: opts.maxMB ?? 1,
      initialQuality: 0.88,
      fileType: "image/webp",
      useWebWorker: true,
      // The worker runs from a blob: URL, so it needs an absolute address.
      libURL: new URL(compressorScript, window.location.href).href,
    }).catch((err: unknown) => {
      throw readable(err);
    });
    // A small copy for lists (cards, grids, strips): about a tenth of the bytes.
    if (opts.thumbSide) {
      thumb = await imageCompression(source, {
        maxWidthOrHeight: opts.thumbSide,
        maxSizeMB: 0.15,
        initialQuality: 0.85,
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

/** Longest side of stored photos, and of their thumbnails (sized for 2-3x screens). */
export const FULL_SIDE = 2048;
export const THUMB_SIDE = 720;

/**
 * srcset for a photo with an optional thumbnail: the browser downloads the
 * small copy where it is sharp enough for the box and the screen density, and
 * the full photo where it isn't, so nothing shows blurry or oversized.
 */
export function photoSrcSet(full: string, thumb: string | null | undefined, thumbSide = THUMB_SIDE, fullSide = FULL_SIDE): string | undefined {
  return thumb && thumb !== full ? `${thumb} ${thumbSide}w, ${full} ${fullSide}w` : undefined;
}

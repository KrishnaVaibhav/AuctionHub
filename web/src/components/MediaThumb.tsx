import { PlayIcon } from "@phosphor-icons/react";
import { photoSrcSet, publicUrl, thumbUrl } from "../lib/media";

/**
 * A lot photo or video at list size. Photos (GIFs keep animating) use their
 * thumbnail when there is one; a video shows its first frame with a play
 * badge, so a lot with only a video still has a picture in lists.
 */
export function MediaThumb({
  media,
  className = "",
  playBadge = true,
  sizes = "160px",
}: {
  media: { path: string; thumb_path?: string | null; kind: "image" | "video" };
  className?: string;
  playBadge?: boolean;
  /** How wide the box is (CSS sizes): the browser then picks the copy that stays sharp. */
  sizes?: string;
}) {
  if (media.kind === "video") {
    return (
      <span className={`relative block bg-stone-900 ${className}`}>
        {/* #t=0.1: browsers then paint the first frame instead of a black box. */}
        <video src={`${publicUrl("lot-media", media.path)}#t=0.1`} preload="metadata" muted playsInline className="h-full w-full object-cover" aria-hidden="true" />
        {playBadge && (
          <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-snow">
              <PlayIcon size={14} weight="fill" />
            </span>
          </span>
        )}
      </span>
    );
  }
  const full = publicUrl("lot-media", media.path);
  return (
    <img
      src={thumbUrl(media)}
      srcSet={photoSrcSet(full, media.thumb_path ? thumbUrl(media) : null)}
      sizes={sizes}
      alt=""
      loading="lazy"
      decoding="async"
      className={`object-cover ${className}`}
    />
  );
}

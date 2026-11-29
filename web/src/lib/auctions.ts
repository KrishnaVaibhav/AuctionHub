import { supabase } from "./supabase";
import type { Auction } from "./types";

const BRANDING_MARKER = "/auction-branding/";

/**
 * Permanently delete an auction: its storage files first (lot photos/videos and
 * cover), then the row. Lots, bids, chat, teams and deal chats are removed by
 * cascade. Any file missed here is swept by the Worker's nightly orphan cleanup.
 */
export async function deleteAuctionCompletely(auction: Pick<Auction, "id" | "cover_url" | "cover_thumb_url">): Promise<void> {
  const { data: lots } = await supabase.from("lots").select("id").eq("auction_id", auction.id);
  const lotIds = (lots ?? []).map((l) => l.id as string);

  if (lotIds.length) {
    const { data: media } = await supabase.from("lot_media").select("path, thumb_path").in("lot_id", lotIds);
    const paths = (media ?? []).flatMap((m) => [m.path as string, m.thumb_path as string | null]).filter((p): p is string => Boolean(p));
    for (let i = 0; i < paths.length; i += 100) {
      await supabase.storage.from("lot-media").remove(paths.slice(i, i + 100));
    }
  }

  const covers = [auction.cover_url, auction.cover_thumb_url]
    .map((url) => (url && url.includes(BRANDING_MARKER) ? decodeURIComponent(url.slice(url.indexOf(BRANDING_MARKER) + BRANDING_MARKER.length)) : null))
    .filter((p): p is string => Boolean(p));
  if (covers.length) await supabase.storage.from("auction-branding").remove(covers);

  const { error } = await supabase.rpc("delete_auction", { p_auction_id: auction.id });
  if (error) throw error;
}

export const canDelete = (status: Auction["status"]) => status === "draft" || status === "ended" || status === "cancelled";

export const visibilityLabel: Record<Auction["visibility"], string> = {
  public: "Public",
  unlisted: "Unlisted",
  private: "Private",
};

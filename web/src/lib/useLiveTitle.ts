import { useEffect } from "react";

/**
 * While a lot is live, the browser tab shows its clock and price
 * ("0:12 · ₹60K · Baagh IV"), so a bidder in another tab sees it running
 * down. Null hands the title back to the page.
 */
export function useLiveTitle(text: string | null): void {
  useEffect(() => {
    if (!text) return;
    const before = document.title;
    document.title = text;
    return () => {
      document.title = before;
    };
  }, [text]);
}

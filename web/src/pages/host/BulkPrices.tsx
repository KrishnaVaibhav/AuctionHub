import { useEffect, useMemo, useState } from "react";
import { CurrencyCircleDollarIcon } from "@phosphor-icons/react";
import { supabase, errorMessage } from "../../lib/supabase";
import type { Auction, Lot } from "../../lib/types";

interface Row {
  start: string;
  buyNow: string;
  reserve: string;
}

const str = (n: number | null | undefined) => (n == null ? "" : String(n));
const num = (s: string) => (s.trim() === "" ? null : Number(s));
const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Every lot's start price, buy-now price and secret reserve on one sheet,
 * with "change all by %" for a quick repricing. Only changed lots are saved.
 */
export function BulkPrices({ auction, lots, onDone }: { auction: Auction; lots: Lot[]; onDone: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [base, setBase] = useState<Record<string, Row>>({});
  const [pct, setPct] = useState("10");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const lotIds = lots.map((l) => l.id).join(",");
  useEffect(() => {
    if (!open) return;
    void supabase
      .from("lot_reserves")
      .select("lot_id, reserve_price")
      .in(
        "lot_id",
        lots.map((l) => l.id),
      )
      .then(({ data }) => {
        const reserves = new Map((data ?? []).map((r) => [r.lot_id as string, Number(r.reserve_price)]));
        const next = Object.fromEntries(lots.map((l) => [l.id, { start: str(l.start_price), buyNow: str(l.buy_now_price), reserve: str(reserves.get(l.id)) }]));
        setRows(next);
        setBase(next);
      });
    // Reload only when opened or lots are added/removed: a live update must not wipe what's being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lotIds]);

  const changed = useMemo(() => lots.filter((l) => rows[l.id] && JSON.stringify(rows[l.id]) !== JSON.stringify(base[l.id])), [lots, rows, base]);
  const set = (id: string, patch: Partial<Row>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...patch } }));

  function adjust(dir: 1 | -1) {
    const f = 1 + (dir * (Number(pct) || 0)) / 100;
    setRows((r) =>
      Object.fromEntries(
        Object.entries(r).map(([id, row]) => [
          id,
          { ...row, start: row.start === "" ? "" : String(round(Number(row.start) * f)), buyNow: row.buyNow === "" ? "" : String(round(Number(row.buyNow) * f)) },
        ]),
      ),
    );
  }

  async function save() {
    for (const l of changed) {
      const r = rows[l.id];
      const start = Number(r.start);
      if (r.start.trim() === "" || !Number.isFinite(start) || start < 0) return setMsg({ ok: false, text: `"${l.title}": enter a start price of 0 or more.` });
      const buy = num(r.buyNow);
      if (buy != null && (!Number.isFinite(buy) || buy <= start)) return setMsg({ ok: false, text: `"${l.title}": buy now must be above the start price.` });
    }
    setBusy(true);
    setMsg(null);
    try {
      for (const l of changed) {
        const r = rows[l.id];
        const { error } = await supabase.from("lots").update({ start_price: Number(r.start), buy_now_price: num(r.buyNow) }).eq("id", l.id);
        if (error) throw new Error(`"${l.title}": ${errorMessage(error)}`);
        const reserve = num(r.reserve);
        const res =
          reserve == null
            ? await supabase.from("lot_reserves").delete().eq("lot_id", l.id)
            : await supabase.from("lot_reserves").upsert({ lot_id: l.id, reserve_price: reserve });
        if (res.error) throw new Error(`"${l.title}": ${errorMessage(res.error)}`);
      }
      setMsg({ ok: true, text: `Saved prices for ${changed.length} ${changed.length === 1 ? "lot" : "lots"}.` });
      setBase(rows);
      await onDone();
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  if (lots.length < 2) return null;
  const currency = auction.settings.currency ?? "INR";

  return (
    <div className="card p-4 sm:p-5">
      <button type="button" className="flex w-full items-center gap-3 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-brand-100 text-brand-700">
          <CurrencyCircleDollarIcon size={22} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="section-title block text-base">Edit all prices</span>
          <span className="block text-sm text-stone-500">Start, buy now and reserve for every lot on one sheet, or change them all by a percentage.</span>
        </span>
        <span className="text-sm font-semibold text-brand-700">{open ? "Close" : "Open"}</span>
      </button>

      {open && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-stone-600">Change start and buy-now prices by</span>
            <input className="input w-20 py-1.5" type="number" min={0} max={500} value={pct} onChange={(e) => setPct(e.target.value)} aria-label="Percent" />
            <span>%</span>
            <button type="button" className="btn-ghost py-1.5" onClick={() => adjust(1)}>
              Raise
            </button>
            <button type="button" className="btn-ghost py-1.5" onClick={() => adjust(-1)}>
              Lower
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead className="text-left text-xs text-stone-500">
                <tr>
                  <th className="py-1.5 pr-2">#</th>
                  <th className="py-1.5 pr-2">Lot</th>
                  <th className="py-1.5 pr-2">Start ({currency})</th>
                  <th className="py-1.5 pr-2">Buy now</th>
                  <th className="py-1.5">Reserve (secret)</th>
                </tr>
              </thead>
              <tbody>
                {lots.map((l, i) => {
                  const r = rows[l.id];
                  if (!r) return null;
                  const edited = changed.includes(l);
                  return (
                    <tr key={l.id} className={`border-t border-stone-900/[0.06] dark:border-snow/[0.06] ${edited ? "bg-brand-50/60 dark:bg-brand-500/10" : ""}`}>
                      <td className="py-1.5 pr-2 font-mono text-xs text-stone-500">{i + 1}</td>
                      <td className="max-w-48 truncate py-1.5 pr-2 font-medium">{l.title}</td>
                      <td className="py-1.5 pr-2">
                        <input className="input py-1.5" type="number" min={0} step="0.01" value={r.start} onChange={(e) => set(l.id, { start: e.target.value })} aria-label={`Start price of ${l.title}`} />
                      </td>
                      <td className="py-1.5 pr-2">
                        <input className="input py-1.5" type="number" min={0} step="0.01" placeholder="None" value={r.buyNow} onChange={(e) => set(l.id, { buyNow: e.target.value })} aria-label={`Buy now price of ${l.title}`} />
                      </td>
                      <td className="py-1.5">
                        <input className="input py-1.5" type="number" min={0} step="0.01" placeholder="None" value={r.reserve} onChange={(e) => set(l.id, { reserve: e.target.value })} aria-label={`Reserve of ${l.title}`} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {msg && <p className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
          <div className="flex gap-2">
            <button type="button" className="btn-primary" disabled={busy || changed.length === 0} onClick={() => void save()}>
              {busy ? "Saving..." : changed.length ? `Save ${changed.length} ${changed.length === 1 ? "change" : "changes"}` : "No changes"}
            </button>
            {changed.length > 0 && (
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => setRows(base)}>
                Undo changes
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

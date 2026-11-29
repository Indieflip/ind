"use client";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import type { Catalog, Draft } from "@/lib/reception-types";
import { fmtMoney } from "@/lib/format";
import { matches } from "@/lib/search";
import { Icon } from "../Icon";
import { lineFromProduct } from "./helpers";

type OriginLine = { productId: number | null; name: string; unit: string; categoryId: number | null; lot: string; reason: string; ref: string; qty: number | null; price: number | null };
export type Origin = { id: number; no: string; date: string; bl: string | null; docs: string[]; total: number; lines: OriginLine[] };
/** Livraisons choisies d'un bon de reprise (la première = livraison d'origine, les autres en plus) */
export const chosenOrigins = (d: Draft) => [d.originReceptionId, ...(d.originExtraIds ?? [])].filter((x): x is number => !!x);

function useOrigins(draft: Draft, params: Record<string, string> | null) {
  const [list, setList] = useState<Origin[] | null>(null);
  const key = params ? new URLSearchParams(params).toString() : "";
  useEffect(() => {
    if (!params) return;
    const ctl = new AbortController();
    fetch(`/api/receptions/origins?${key}`, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : { deliveries: [] }))
      .then((j) => setList(j.deliveries ?? []))
      .catch(() => {});
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  void draft;
  return list;
}

/** Bon de reprise : une seule liste des livraisons du fournisseur (6 derniers mois, plus récentes d'abord), plusieurs choix possibles, ou « Pas de livraison » */
export function OriginPicker({ draft, setDraft, title, hint }: { draft: Draft; setDraft: (fn: (d: Draft) => Draft) => void; title?: string; hint?: string }) {
  const { t, locale } = useI18n();
  const R = t.returnSlip;
  const [q, setQ] = useState("");
  const chosen = chosenOrigins(draft);
  const hasSupplier = !!draft.supplierId || !!draft.supplierName.trim();
  const list = useOrigins(draft, hasSupplier ? { supplierId: String(draft.supplierId ?? ""), supplierName: draft.supplierName, include: chosen.join(",") } : null);
  const all = list ?? [];
  const shown = q.trim() ? all.filter((o) => matches(`${o.no} ${o.docs.join(" ")} ${o.lines.map((l) => l.name).join(" ")}`, q)) : all;
  const toggle = (id: number) => setDraft((d) => {
    const cur = chosenOrigins(d);
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    return { ...d, noReturnDoc: false, originReceptionId: next[0] ?? null, originExtraIds: next.slice(1) };
  });
  const fmtDay = (v: string) => new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "2-digit", month: "2-digit", year: "2-digit" }).format(new Date(v));

  return (
    <section className="space-y-3 rounded-2xl border border-amber-200 bg-gradient-to-b from-amber-50 to-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold"><span className="rounded-lg bg-amber-500 px-1.5 text-white">↩</span> {title ?? R.originTitle}</h3>
        <button type="button" onClick={() => setDraft((d) => ({ ...d, noReturnDoc: !d.noReturnDoc, ...(!d.noReturnDoc ? { originReceptionId: null, originExtraIds: [] } : {}) }))}
          className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${draft.noReturnDoc ? "border-stone-700 bg-stone-800 text-white" : "border-stone-300 bg-white text-stone-700"}`}>
          {draft.noReturnDoc ? "✓ " : ""}{R.noDelivery}
        </button>
      </div>
      {draft.noReturnDoc ? <p className="text-sm text-stone-600">{R.noDeliveryHint}</p> : !hasSupplier ? <p className="text-sm text-stone-500">{R.pickSupplierFirst}</p> : (
        <>
          {all.length > 8 && <input className="input py-2 text-sm" placeholder={R.searchOrigin} value={q} onChange={(e) => setQ(e.target.value)} />}
          {list == null ? <p className="animate-pulse text-sm text-stone-500">{R.originLoading}</p>
            : shown.length === 0 ? <p className="text-sm text-stone-500">{R.noOriginForSupplier}</p>
            : (
              <ul className="max-h-80 divide-y divide-stone-100 overflow-y-auto rounded-xl border border-stone-200 bg-white">
                {shown.map((o) => {
                  const on = chosen.includes(o.id);
                  return (
                    <li key={o.id}>
                      <label className={`flex cursor-pointer items-center gap-3 px-3 py-2 text-sm ${on ? "bg-amber-50" : "hover:bg-stone-50"}`}>
                        <input type="checkbox" className="h-4 w-4 shrink-0 accent-amber-500" checked={on} onChange={() => toggle(o.id)} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2"><span className="font-bold">{o.no}</span><span className="shrink-0 text-xs capitalize text-stone-500">{fmtDay(o.date)}</span></span>
                          <span className="block truncate text-xs text-stone-600">{o.docs.join(" · ") || t.receptions.noBl} · {o.lines.length} {R.products}{o.total ? ` · ${fmtMoney(o.total, locale)}` : ""}</span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          <p className="text-xs text-stone-600">{chosen.length ? `${chosen.length} ${R.chosenCount} · ${hint ?? R.originHintStep2}` : R.autoAnomaly}</p>
        </>
      )}
    </section>
  );
}

/** Étape Contrôle d'un bon de reprise : produits des livraisons choisies, à reprendre un par un ou tous */
export function OriginProducts({ draft, setDraft, catalog }: { draft: Draft; setDraft: (fn: (d: Draft) => Draft) => void; catalog?: Catalog }) {
  const { t, locale } = useI18n();
  const R = t.returnSlip;
  const chosen = chosenOrigins(draft);
  const list = useOrigins(draft, chosen.length ? { include: chosen.join(",") } : null);
  const [open, setOpen] = useState(true);
  if (!chosen.length || draft.noReturnDoc) return null;
  const fmt = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));
  const key = (name: string, origin: number | null | undefined) => `${name.trim().toLowerCase()}|${origin ?? ""}`;
  const have = new Set(draft.lines.map((l) => key(l.productName, l.originReceptionId)));
  const add = (o: Origin, items: OriginLine[]) => setDraft((d) => {
    const got = new Set(d.lines.map((l) => key(l.productName, l.originReceptionId)));
    const added = items.filter((x) => !got.has(key(x.name, o.id))).map((x) => {
      const p = x.productId ? catalog?.products.find((c) => c.id === x.productId) ?? null : null;
      return lineFromProduct(p, { productId: x.productId, productName: x.name, unit: x.unit || p?.unit || "Pièce", categoryId: x.categoryId ?? p?.categoryId ?? null,
        qtyOrdered: fmt(x.qty), qtyReceived: fmt(x.qty), unitPrice: fmt(x.price), lot: x.lot, reason: x.reason, decision: "conform",
        originReceptionId: o.id, originRef: x.ref });
    });
    return { ...d, lines: [...d.lines, ...added] };
  });
  const sel = (list ?? []).filter((o) => chosen.includes(o.id));
  return (
    <section className="overflow-hidden rounded-2xl border border-amber-200 bg-white">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between gap-2 bg-amber-50 px-4 py-3 text-left">
        <span className="font-semibold">↩ {R.originProducts}</span>
        <span className={`text-stone-400 transition ${open ? "rotate-90" : ""}`}>▸</span>
      </button>
      {open && (list == null ? <p className="animate-pulse p-4 text-sm text-stone-500">{R.originLoading}</p> : (
        <div className="divide-y divide-stone-100">
          {sel.map((o) => {
            const left = o.lines.filter((x) => !have.has(key(x.name, o.id)));
            return (
              <div key={o.id} className="p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm"><strong>{o.no}</strong> <span className="text-stone-500">· {o.docs.join(" · ") || t.receptions.noBl}</span></p>
                  <button type="button" disabled={!left.length} onClick={() => add(o, left)} className="btn-secondary px-3 py-1 text-sm disabled:opacity-50">
                    <Icon name="plus" className="h-4 w-4" /> {R.takeAll} ({left.length})
                  </button>
                </div>
                <ul className="space-y-1">
                  {o.lines.map((x, i) => {
                    const added = have.has(key(x.name, o.id));
                    return (
                      <li key={i} className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm ${added ? "bg-emerald-50" : "bg-stone-50"}`}>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{x.name}</span>
                          <span className="block text-xs text-stone-500">{fmt(x.qty) || "—"} {x.unit}{x.price != null ? ` · ${fmtMoney(x.price, locale)}` : ""}</span>
                        </span>
                        {added ? <span className="shrink-0 text-xs font-semibold text-emerald-700">✓ {R.added}</span>
                          : <button type="button" onClick={() => add(o, [x])} className="btn-primary shrink-0 !bg-amber-500 px-3 py-1 text-sm hover:!bg-amber-600"><Icon name="plus" className="h-4 w-4" /> {R.take}</button>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      ))}
    </section>
  );
}

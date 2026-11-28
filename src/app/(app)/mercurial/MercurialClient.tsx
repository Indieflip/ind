"use client";
import { MoneyInput } from "@/components/MoneyInput";
import { appAlert, appConfirm } from "@/components/Confirm";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  addMercurialRowAction, addUnitAction, deleteUnitAction, renameUnitAction, setProductActiveAction, updateMercurialRowAction,
} from "@/lib/actions/mercurial";
import { useI18n } from "@/lib/i18n/client";
import { fmtDate, fmtMoney, sentence } from "@/lib/format";
import { Icon } from "@/components/Icon";
import { UnitSelect } from "@/components/UnitSelect";
import { NatureSelect } from "@/components/NatureSelect";
import { matches, normalize } from "@/lib/search";
import { similarity } from "@/lib/fuzzy";
import { SupplierCombo } from "@/components/SupplierCombo";
import { FilterInput, Pager, ResetFilters } from "@/components/table/FilterInput";
import { useTable, type ColumnDef } from "@/components/table/useTable";
import { SortTh } from "@/components/table/DataTable";
import { DateRangeFilter } from "@/components/table/DateRangeFilter";

const parisDayOf = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

interface Opt { id: number; name: string }
interface Row {
  id: number; supplierId: number; supplier: string; nature: string | null;
  name: string; unit: string; priceMin: number | null; price: number | null; priceLocked: boolean; active: boolean;
  /** Doublon choisi à la main (sinon détection automatique) */
  duplicateFlag?: string | null;
  /** Produit de l'onglet Fruits et légumes (prix du mois en cours) */
  fv: boolean;
  /** Dernière mise à jour du produit (création, variation de prix, ligne de l'historique du Mercurial) */
  updated?: string | null;
  /** Date de création du produit (ISO) */
  created?: string;
}

export function AddRow({ suppliers, units, natures, fixedSupplier, existing = [], categories = [] }: { suppliers: Opt[]; units: string[]; natures: string[]; fixedSupplier?: Opt; existing?: { supplierId: number; name: string }[]; categories?: Opt[] }) {
  const { t } = useI18n();
  const m = t.mercurial;
  const router = useRouter();
  const [state, action, pending] = useActionState(addMercurialRowAction, undefined);
  const [supplierId, setSupplierId] = useState(fixedSupplier ? String(fixedSupplier.id) : "");
  const [unit, setUnit] = useState(units[0] ?? "Kg");
  const [natureKey, setNatureKey] = useState(0);
  const [supplierKey] = useState(0);
  const [name, setName] = useState("");
  // Produits proches chez ce fournisseur : avertit avant de créer un doublon
  const similar = useMemo(
    () =>
      supplierId && name.trim().length >= 3
        ? existing.filter((e) => String(e.supplierId) === supplierId && (matches(e.name, name) || similarity(e.name, name) >= 0.4)).slice(0, 5)
        : [],
    [existing, supplierId, name],
  );
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      const keep = supplierId; // on garde le fournisseur pour enchaîner les saisies
      ref.current?.reset();
      setName("");
      setSupplierId(keep);
      setNatureKey((k) => k + 1);
      (ref.current?.querySelector('input[name="name"]') as HTMLInputElement | null)?.focus();
    }
  }, [state, supplierId]);
  return (
    <form ref={ref} action={action} className="card space-y-3 p-4">
      <h2 className="font-semibold">{m.addProduct}</h2>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.6fr_1fr_0.8fr_0.8fr]">
        <div>
          <span className="label">{t.common.supplier} *</span>
          {fixedSupplier ? (
            <>
              <input type="hidden" name="supplierId" value={fixedSupplier.id} />
              <p className="input bg-stone-50 font-medium">{fixedSupplier.name}</p>
            </>
          ) : (
          <SupplierCombo
            key={supplierKey}
            suppliers={suppliers}
            value={supplierId ? Number(supplierId) : null}
            onChange={(id) => setSupplierId(id ? String(id) : "")}
            placeholder={t.common.search}
            required
            extraOption={{ label: m.addSupplierLink, onPick: () => router.push("/mercurial/fournisseurs#new") }}
          />
          )}
        </div>
        <label className="relative">
          <span className="label">{t.common.product} *</span>
          <input name="name" className="input" required value={name} onChange={(e) => setName(e.target.value)} />
          {similar.length > 0 && (
            <div className="absolute left-0 right-0 z-20 mt-1 rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs shadow">
              <p className="mb-1 font-semibold text-amber-900">{m.similarTitle}</p>
              <ul className="list-disc pl-4 text-stone-700">{similar.map((x) => <li key={x.name}>{x.name}</li>)}</ul>
            </div>
          )}
        </label>
        <label><span className="label">{t.common.unit} *</span><UnitSelect name="unit" value={unit} units={units} onChange={setUnit} required /></label>
        <label><span className="label">{m.priceMin}</span><MoneyInput name="priceMin" /></label>
        <label><span className="label">{m.priceMax}</span><MoneyInput name="price" /></label>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1.4fr_2fr_1fr_auto] sm:items-end">
        {/* Catégorie (seuils de température, DLC) : sinon déduite de la nature */}
        <label>
          <span className="label">{t.common.category}</span>
          <select name="categoryId" className="input" defaultValue="" key={`cat-${natureKey}`}>
            <option value="">—</option>
            {[...categories].sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" })).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <div>
          <span className="label">{m.nature}</span>
          <NatureSelect key={natureKey} name="nature" value="" options={natures} />
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm" title={m.lockedHint}>
          <input type="checkbox" name="priceLocked" className="h-4 w-4 accent-brand-600" /> 🔒 {m.locked}
        </label>
        <button className="btn-primary" disabled={pending || !supplierId}><Icon name="plus" className="h-4 w-4" />{t.common.add}</button>
      </div>
      {state?.error && <p className="text-sm text-red-600">{state.error === "exists" ? m.exists : t.common.error}</p>}
    </form>
  );
}

export function UnitsPanel({ units }: { units: Opt[] }) {
  const { t } = useI18n();
  const [pending, start] = useTransition();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  return (
    <div className="card space-y-2 p-3">
      <h2 className="text-sm font-semibold">{t.mercurial.units}</h2>
      <ul className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
        {units.map((u) => (
          <li key={u.id} className="flex items-center gap-0.5 rounded-full border border-stone-300 bg-white py-0 pl-2 pr-0.5 text-xs">
            <input
              className="bg-transparent outline-none"
              size={Math.max(3, u.name.length)}
              defaultValue={u.name}
              onBlur={(e) => e.target.value.trim() && e.target.value !== u.name && start(() => renameUnitAction(u.id, e.target.value))}
            />
            <button
              type="button"
              className="rounded-full p-1 text-stone-400 hover:bg-stone-100 hover:text-red-600"
              aria-label={t.common.delete}
              onClick={async () => {
                if (!await appConfirm(`${t.mercurial.unitDeleteConfirm}\n${u.name}`)) return;
                start(async () => {
                  const r = await deleteUnitAction(u.id);
                  setError(r.error ? t.mercurial.unitUsed : "");
                });
              }}
            >
              <Icon name="x" className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <input className="input py-1.5 text-sm" value={name} placeholder={t.mercurial.addUnit} onChange={(e) => setName(e.target.value)} />
        <button type="button" className="btn-secondary py-1.5" disabled={!name.trim() || pending} onClick={() => start(async () => { await addUnitAction(name); setName(""); })}>
          <Icon name="plus" className="h-4 w-4" />
        </button>
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

export function MercurialTable({ rows, suppliers, units, natures, editable }: {
  rows: Row[]; suppliers: Opt[]; units: string[]; natures: string[]; editable: boolean;
}) {
  const { t, locale } = useI18n();
  const m = t.mercurial;
  const [lockedOnly, setLockedOnly] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const money = (n: number | null) => (n != null ? fmtMoney(n, locale) : "");
  // Doublon : même produit (même nom et même unité) enregistré plusieurs fois chez le même fournisseur
  const dupKey = (r: Row) => `${r.supplierId}|${normalize(r.name)}|${r.unit.trim().toLowerCase()}`;
  const dups = useMemo(() => {
    const n = new Map<string, number>();
    for (const r of rows) if (r.active) n.set(dupKey(r), (n.get(dupKey(r)) ?? 0) + 1);
    return new Set([...n].filter(([, c]) => c > 1).map(([k]) => k));
  }, [rows]);
  const isDup = (r: Row) => r.active && dups.has(dupKey(r));
  // À vérifier : produits très proches chez le même fournisseur (même nom avec une autre unité, ou nom presque identique)
  const toCheck = useMemo(() => {
    const out = new Set<number>();
    const bySupplier = new Map<number, Row[]>();
    for (const r of rows) if (r.active) bySupplier.set(r.supplierId, [...(bySupplier.get(r.supplierId) ?? []), r]);
    for (const list of bySupplier.values()) {
      const keyed = list.map((r) => ({ r, n: normalize(r.name) }));
      for (let i = 0; i < keyed.length; i++) {
        for (let j = i + 1; j < keyed.length; j++) {
          const a = keyed[i], b = keyed[j];
          if (dups.has(dupKey(a.r)) && dupKey(a.r) === dupKey(b.r)) continue;
          if (a.n.slice(0, 4) !== b.n.slice(0, 4)) continue;
          if (a.n === b.n || similarity(a.r.name, b.r.name) >= 0.9) { out.add(a.r.id); out.add(b.r.id); }
        }
      }
    }
    return out;
  }, [rows, dups]);
  // Choix fait à la main (Oui / À vérifier / Non) prioritaire sur la détection automatique
  const dupLabel = (r: Row) =>
    r.duplicateFlag === "oui" ? m.dupYes : r.duplicateFlag === "a_verifier" ? m.dupCheck : r.duplicateFlag === "non" ? "" : isDup(r) ? m.dupYes : r.active && toCheck.has(r.id) ? m.dupCheck : "";
  const cols: ColumnDef<Row>[] = useMemo(
    () => [
      { key: "supplier", text: (r) => r.supplier, options: suppliers.map((s) => s.name) },
      { key: "nature", text: (r) => r.nature ?? "", options: natures },
      { key: "name", text: (r) => r.name },
      { key: "unit", text: (r) => r.unit, options: [...new Set([...units, ...rows.map((r) => r.unit).filter(Boolean)])].sort((a, b) => a.localeCompare(b, "fr")) },
      { key: "priceMin", text: (r) => money(r.priceMin), sort: (r) => r.priceMin },
      { key: "price", text: (r) => money(r.price), sort: (r) => r.price },
      { key: "dup", text: (r) => dupLabel(r), options: [m.dupYes, m.dupCheck] },
      // Date de création du produit (filtre « période »)
      { key: "created", text: (r) => (r.created ? fmtDate(r.created, locale) : ""), sort: (r) => r.created ?? "", date: (r) => (r.created ? parisDayOf(r.created) : null) },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [suppliers, natures, units, locale, rows, dups, toCheck],
  );
  const base = useMemo(() => rows.filter((r) => (showInactive || r.active) && (!lockedOnly || r.priceLocked)), [rows, showInactive, lockedOnly]);
  const tb = useTable(base, cols, { pageSize: 1000 });
  // Sélection de plusieurs produits : nature et / ou unité mises à jour en une fois
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [bulkNature, setBulkNature] = useState("");
  const [bulkUnit, setBulkUnit] = useState("");
  const [bulkKey, setBulkKey] = useState(0);
  const [bulkBusy, setBulkBusy] = useState(false);
  const toggle = (id: number) => setSel((x) => { const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allShown = tb.pageRows.length > 0 && tb.pageRows.every((r) => sel.has(r.id));
  const applyBulk = async () => {
    if (!bulkNature.trim() && !bulkUnit.trim()) return;
    setBulkBusy(true);
    let refused = 0;
    for (const id of sel) {
      const res = await updateMercurialRowAction(id, { ...(bulkNature.trim() ? { nature: bulkNature } : {}), ...(bulkUnit.trim() ? { unit: bulkUnit } : {}) });
      if (res && "error" in res) refused++;
    }
    setBulkBusy(false);
    setSel(new Set()); setBulkNature(""); setBulkUnit(""); setBulkKey((k) => k + 1);
    if (refused) await appAlert(`${refused} ${m.bulkRefused}`);
  };
  const labels: Record<string, [string, "right" | undefined]> = {
    id: ["N°", "right"], supplier: [t.common.supplier, undefined], nature: [m.nature, undefined], name: [m.products, undefined], unit: [t.common.unit, undefined],
    priceMin: [m.priceMin, "right"], price: [m.priceMax, "right"], updated: [m.updated, undefined], dup: [m.duplicate, undefined], created: [m.createdCol, undefined],
  };
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2 rounded bg-sky-50 px-2 py-1 text-sky-900">
          <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={lockedOnly} onChange={(e) => setLockedOnly(e.target.checked)} /> 🔒 {m.lockedOnly}
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> {m.showInactive}
        </label>
        <span className="text-stone-500">{tb.filtered.length} {m.count}{editable && ` · ${m.priceTraced}`}</span>
      </div>
      {editable && sel.size > 0 && (
        <div className="mb-2 flex flex-wrap items-end gap-2 rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm">
          <p className="w-full font-semibold text-brand-800 sm:w-auto sm:self-center"><strong>{sel.size}</strong> {m.bulkSelected}</p>
          <div className="min-w-[12rem] flex-1"><span className="label">{m.nature}</span><NatureSelect key={`n-${bulkKey}`} value="" options={natures} onChange={setBulkNature} /></div>
          <label className="w-36"><span className="label">{t.common.unit}</span><UnitSelect key={`u-${bulkKey}`} className="input" value={bulkUnit} units={["", ...units]} onChange={setBulkUnit} /></label>
          <button type="button" className="btn-primary" disabled={bulkBusy || (!bulkNature.trim() && !bulkUnit.trim())} onClick={applyBulk}><Icon name="check" className="h-4 w-4" /> {bulkBusy ? t.common.loading : m.bulkApply}</button>
          <button type="button" className="btn-ghost" onClick={() => setSel(new Set())}>{t.common.cancel}</button>
        </div>
      )}
      <div className="card overflow-hidden">
        <div className="max-h-[75vh] overflow-y-auto">
          <table className="table">
            <colgroup>
              {editable && <col className="w-8" />}
              <col className="w-[15%]" /><col className="w-[12%]" /><col /><col className="w-[8%]" /><col className="w-[10%]" /><col className="w-[10%]" /><col className="w-[7%]" /><col className="w-[8%]" /><col className="w-[9%]" />
            </colgroup>
            <thead className="sticky top-0 z-10">
              <tr>
                {editable && <th className="w-8"><input type="checkbox" className="h-4 w-4 accent-brand-600" aria-label={m.bulkAll} checked={allShown} onChange={() => setSel(allShown ? new Set() : new Set(tb.pageRows.map((r) => r.id)))} /></th>}
                {cols.map((c) => <SortTh key={c.key} label={labels[c.key][0]} align={labels[c.key][1]} active={tb.sort?.key === c.key} dir={tb.sort?.dir} onClick={() => tb.toggleSort(c.key)} />)}
                <th />
              </tr>
              <tr>
                {editable && <th className="bg-white" />}
                {cols.map((c) => (
                  <th key={c.key} className="bg-white py-1.5">
                    {c.date
                      ? <DateRangeFilter value={tb.filters[c.key] ?? ""} onChange={(v) => tb.setFilter(c.key, v)} />
                      : <FilterInput value={tb.filters[c.key] ?? ""} onChange={(v) => tb.setFilter(c.key, v)} options={tb.options[c.key]} />}
                  </th>
                ))}
                <th className="bg-white py-1.5 text-right"><ResetFilters onClick={tb.reset} active={tb.active} /></th>
              </tr>
            </thead>
            <tbody>
              {tb.pageRows.map((r) => <MercurialRow key={r.id} r={r} dup={dupLabel(r)} suppliers={suppliers} units={units} natures={natures} editable={editable}
                selectCell={editable ? <td className="w-8"><input type="checkbox" className="h-4 w-4 accent-brand-600" checked={sel.has(r.id)} onChange={() => toggle(r.id)} aria-label={r.name} /></td> : null} />)}
            </tbody>
          </table>
        </div>
        <Pager page={tb.page} pages={tb.pages} total={tb.filtered.length} pageSize={tb.pageSize} onPage={tb.setPage} />
      </div>
    </>
  );
}

function MercurialRow({ r, dup = "", suppliers, units, natures, editable, selectCell = null }: { r: Row; dup?: string; suppliers: Opt[]; units: string[]; natures: string[]; editable: boolean; selectCell?: React.ReactNode }) {
  const { t, locale } = useI18n();
  const m = t.mercurial;
  const [edit, setEdit] = useState(false);
  const [pending, start] = useTransition();
  const [unit, setUnit] = useState(r.unit);
  const save = (data: Parameters<typeof updateMercurialRowAction>[1]) =>
    start(async () => {
      const res = await updateMercurialRowAction(r.id, data);
      // Modification refusée : elle créerait un doublon chez ce fournisseur
      if (res && "error" in res && res.error === "exists") await appAlert(m.duplicateEdit);
    });
  const str = (n: number | null) => (n != null ? String(n).replace(".", ",") : "");

  if (!edit) {
    return (
      <tr className={r.active ? "" : "opacity-50"}>
        {selectCell}
        <td className="text-stone-600"><Link href={`/mercurial/fournisseurs/${r.supplierId}`} className="hover:text-brand-700 hover:underline">{sentence(r.supplier)}</Link></td>
        <td className="text-stone-600">{r.fv ? <span className="badge bg-lime-100 text-lime-800">{r.nature ?? m.fvTag}</span> : r.nature ?? ""}</td>
        <td className="font-medium">
          <Link href={`/mercurial/produits/${r.id}`} className="hover:text-brand-700 hover:underline" title={m.productAccount}>{r.name}</Link>
          {r.priceLocked && <span className="ml-1.5 badge bg-sky-100 text-sky-800" title={m.lockedHint}>🔒 {m.locked}</span>}
        </td>
        <td>{r.unit}</td>
        <td className="whitespace-nowrap text-right tabular-nums">{r.priceMin != null ? fmtMoney(r.priceMin, locale) : ""}</td>
        <td className="whitespace-nowrap text-right tabular-nums">{r.price != null ? fmtMoney(r.price, locale) : ""}</td>
        <td>
          {editable ? (
            // Doublon modifiable : Oui / À vérifier / Non ; « Auto » revient à la détection
            <select
              className={`w-full rounded-md border px-1 py-0.5 text-xs ${dup === m.dupYes ? "border-amber-300 bg-amber-50 text-amber-900" : dup === m.dupCheck ? "border-sky-300 bg-sky-50 text-sky-800" : "border-stone-200 bg-white text-stone-400"}`}
              value={r.duplicateFlag ?? ""}
              onChange={(e) => save({ duplicateFlag: e.target.value })}
              aria-label={m.duplicate}
            >
              <option value="">{dup ? `${dup} (${m.dupAuto})` : `— (${m.dupAuto})`}</option>
              <option value="oui">{m.dupYes}</option>
              <option value="a_verifier">{m.dupCheck}</option>
              <option value="non">{m.dupNo}</option>
            </select>
          ) : dup && <span className={`badge ${dup === m.dupYes ? "bg-amber-100 text-amber-900" : "bg-sky-100 text-sky-800"}`}>{dup}</span>}
        </td>
        <td className="whitespace-nowrap text-stone-600">{r.created ? fmtDate(r.created, locale) : ""}</td>
        <td className="text-right">
          {editable && !r.fv && <button className="btn-ghost px-1.5 py-1 text-xs" onClick={() => setEdit(true)} title={t.common.edit}><Icon name="edit" className="h-3.5 w-3.5" /> <span className="hidden xl:inline">{t.common.edit}</span></button>}
          {editable && r.fv && <Link href="/mercurial/fruits-legumes" className="btn-ghost px-1.5 py-1 text-xs" title={m.fvEdit}><Icon name="leaf" className="h-3.5 w-3.5" /> <span className="hidden xl:inline">{t.common.edit}</span></Link>}
        </td>
      </tr>
    );
  }
  return (
    <tr className="bg-brand-50/40 align-top">
      {selectCell}
      <td>
        <select className="input py-1.5" defaultValue={r.supplierId} onChange={(e) => save({ supplierId: Number(e.target.value) })}>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </td>
      <td><NatureSelect value={r.nature ?? ""} options={natures} onChange={(v) => save({ nature: v })} /></td>
      <td>
        <input className="input py-1.5 font-medium" defaultValue={r.name} onBlur={(e) => e.target.value.trim() && e.target.value !== r.name && save({ name: e.target.value })} />
        <label className="mt-1.5 flex items-center gap-2 text-xs" title={m.lockedHint}>
          <input type="checkbox" defaultChecked={r.priceLocked} className="h-4 w-4 accent-brand-600" onChange={(e) => save({ priceLocked: e.target.checked })} /> 🔒 {m.locked}
        </label>
      </td>
      <td><UnitSelect className="input py-1.5" value={unit} units={units} onChange={(u) => { setUnit(u); save({ unit: u }); }} /></td>
      <td><MoneyInput className="input py-1.5 text-right" defaultValue={str(r.priceMin)} onBlur={(e) => e.target.value !== str(r.priceMin) && save({ priceMin: e.target.value })} /></td>
      <td><MoneyInput className="input py-1.5 text-right" defaultValue={str(r.price)} onBlur={(e) => e.target.value !== str(r.price) && save({ price: e.target.value })} /></td>
      <td>{dup && <span className={`badge ${dup === m.dupYes ? "bg-amber-100 text-amber-900" : "bg-sky-100 text-sky-800"}`}>{dup}</span>}</td>
      <td className="whitespace-nowrap text-stone-600">{r.created ? fmtDate(r.created, locale) : ""}</td>
      <td className="text-right">
        <button
          type="button"
          className="btn-ghost px-2 py-1 text-xs text-red-600"
          disabled={pending}
          onClick={async () => { if (await appConfirm(r.active ? t.suppliers.deleteWarning : `${t.suppliers.reactivate} ?`)) start(() => setProductActiveAction(r.id, !r.active)); }}
        >
          {r.active ? t.suppliers.deactivate : t.suppliers.reactivate}
        </button>
        <button className="btn-secondary px-2 py-1" onClick={() => setEdit(false)} aria-label={t.common.close}><Icon name="check" className="h-4 w-4" /></button>
      </td>
    </tr>
  );
}

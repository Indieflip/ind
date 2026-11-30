"use client";
import { useI18n } from "@/lib/i18n/client";
import { WEIGH_TYPE } from "@/lib/anomaly";
import type { Catalog, DraftLine } from "@/lib/reception-types";
import { detectedTypes } from "./helpers";

/** Bloc d'un produit : anomalies détectées en direct pendant la saisie (étiquettes orange) */
export function DetectedChips({ line, catalog, truckTemp, inline }: { line: DraftLine; catalog?: Catalog; truckTemp?: string; inline?: boolean }) {
  const { t } = useI18n();
  const list = detectedTypes(line, catalog, t.anomalies.types, WEIGH_TYPE, truckTemp);
  if (!list.length) return null;
  if (inline) return <>{list.map((x) => <span key={x} className="rounded-full bg-orange-500 px-2 py-0.5 text-xs font-semibold text-white">{x}</span>)}</>;
  return (
    <p className="mb-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-orange-50 px-2.5 py-1.5 text-xs ring-1 ring-orange-200">
      <span className="font-semibold text-orange-900">⚠ {t.wizard.detectedTitle} :</span>
      {list.map((x) => <span key={x} className="rounded-full bg-orange-500 px-2 py-0.5 font-semibold text-white">{x}</span>)}
    </p>
  );
}

"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { SORT_OPTIONS, buildHref } from "@/lib/deals-url";

/** "Ordenar por" at the end of the results line. The default is "Próxima atividade". */
/** `closedOnly`: on the Ganhos/Perdidos tabs the default order is "most recently closed". */
export function DealsSortSelect({ stacked = false, closedOnly = false }: { stacked?: boolean; closedOnly?: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const current = searchParams.get("sortBy") || "next";
  const known = SORT_OPTIONS.some((o) => o.value === current) ? current : "next";
  return (
    <label className={stacked ? "block" : "inline-flex items-center gap-2"}>
      <span className={stacked ? "mb-1 block text-sm font-medium text-gray-100" : "text-[15px] text-gray-200"}>Ordenar por</span>
      <span className={`relative ${stacked ? "flex" : "inline-flex"}`}>
        <select
          value={known}
          onChange={(e) => router.push(buildHref(searchParams, { sortBy: e.target.value === "next" ? null : e.target.value }), { scroll: false })}
          className={`field-ctl cursor-pointer appearance-none rounded-lg border pl-3 pr-9 text-[15px] font-medium text-white ${stacked ? "h-11 w-full" : "h-10"}`}
        >
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.value === "next" && closedOnly ? "Fechados mais recentes" : o.label}</option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-200" aria-hidden />
      </span>
    </label>
  );
}

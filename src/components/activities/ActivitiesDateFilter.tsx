"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { buildHref } from "@/lib/activities-url";

const INPUT = "field-ctl h-11 w-full rounded-lg border px-3 text-[15px] text-white";

/** Custom date range (the quick presets live in the toolbar). */
export function ActivitiesDateFilter() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dateFrom = searchParams.get("dateFrom") || "";
  const dateTo = searchParams.get("dateTo") || "";

  const update = (from: string, to: string) =>
    router.push(buildHref(searchParams, { dateFrom: from || null, dateTo: to || null }));

  return (
    <div className="grid grid-cols-2 gap-3">
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-100">De</span>
        <input type="date" value={dateFrom} onChange={(e) => update(e.target.value, dateTo || e.target.value)} className={INPUT} />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-100">Até</span>
        <input type="date" value={dateTo} onChange={(e) => update(dateFrom || e.target.value, e.target.value)} className={INPUT} />
      </label>
    </div>
  );
}

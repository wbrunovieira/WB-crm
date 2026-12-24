"use client";

import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { buildHref } from "@/lib/activities-url";

interface ActivitiesLeadFiltersProps {
  /** Distinct lead segments (GET /leads/segments). */
  segments?: string[];
}

const INPUT = "field-ctl h-11 w-full rounded-lg border px-3 text-[15px] text-white";

/** Segment / city / state filters over the lead of each activity (lives in the filters panel). */
export function ActivitiesLeadFilters({ segments = [] }: ActivitiesLeadFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cityRef = useRef<HTMLInputElement>(null);
  const stateRef = useRef<HTMLInputElement>(null);
  const city = searchParams.get("city") ?? "";
  const state = searchParams.get("state") ?? "";

  useEffect(() => {
    if (cityRef.current && cityRef.current.value !== city) cityRef.current.value = city;
    if (stateRef.current && stateRef.current.value !== state) stateRef.current.value = state;
  }, [city, state]);

  const push = (key: string, value: string) =>
    router.push(buildHref(searchParams, { [key]: value.trim() || null }));

  const pushDebounced = (key: string, value: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => push(key, value), 400);
  };

  return (
    <div className="space-y-3">
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-100">Segmento</span>
        <select
          value={searchParams.get("segment") ?? ""}
          onChange={(e) => push("segment", e.target.value)}
          className={INPUT}
        >
          <option value="">Todos os segmentos</option>
          <option value="__none__">Sem segmento</option>
          {segments.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-[1fr_5rem] gap-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-100">Cidade</span>
          <input ref={cityRef} type="text" defaultValue={city} onChange={(e) => pushDebounced("city", e.target.value)} placeholder="Ex.: Osasco" className={INPUT} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-100">UF</span>
          <input ref={stateRef} type="text" maxLength={2} defaultValue={state} onChange={(e) => pushDebounced("state", e.target.value.toUpperCase())} placeholder="SP" className={`${INPUT} uppercase`} />
        </label>
      </div>
    </div>
  );
}

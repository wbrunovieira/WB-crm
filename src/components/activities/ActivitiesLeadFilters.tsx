"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useRef } from "react";

interface ActivitiesLeadFiltersProps {
  /** Distinct lead segments (GET /leads/segments). */
  segments?: string[];
}

const INPUT =
  "h-9 rounded-md border border-gray-300 bg-white px-2 text-sm placeholder-gray-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";

/** Segment / city / state filters over the lead of each activity. */
export function ActivitiesLeadFilters({ segments = [] }: ActivitiesLeadFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const push = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value.trim()) params.set(key, value.trim());
    else params.delete(key);
    router.push(`/activities?${params.toString()}`);
  };

  const pushDebounced = (key: string, value: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => push(key, value), 400);
  };

  return (
    <div className="flex items-center gap-2">
      <select
        value={searchParams.get("segment") ?? ""}
        onChange={(e) => push("segment", e.target.value)}
        className={`${INPUT} max-w-[220px]`}
        title="Segmento do lead"
        aria-label="Segmento do lead"
      >
        <option value="">Todos os segmentos</option>
        <option value="__none__">Sem segmento</option>
        {segments.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      <input
        type="text"
        defaultValue={searchParams.get("city") ?? ""}
        onChange={(e) => pushDebounced("city", e.target.value)}
        placeholder="Cidade"
        aria-label="Cidade do lead"
        className={`${INPUT} w-32`}
      />
      <input
        type="text"
        maxLength={2}
        defaultValue={searchParams.get("state") ?? ""}
        onChange={(e) => pushDebounced("state", e.target.value.toUpperCase())}
        placeholder="UF"
        aria-label="UF do lead"
        className={`${INPUT} w-14 uppercase`}
      />
    </div>
  );
}

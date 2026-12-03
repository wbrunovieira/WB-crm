"use client";

import { VISIT_ORIGINS, VISIT_ORIGIN_LABELS } from "@/lib/visit-origin";

interface VisitOriginSelectProps {
  value: string;
  onChange: (value: string) => void;
  /** Styling for the dark modals (the activity pages use the light inputs). */
  dark?: boolean;
}

/** Required "Origem da visita" field, shown for in-person visits and presential meetings. */
export function VisitOriginSelect({ value, onChange, dark = false }: VisitOriginSelectProps) {
  return (
    <div>
      <label htmlFor="visitOrigin" className={dark ? "mb-1 block text-xs font-medium text-gray-400" : "block text-sm font-medium text-gray-700"}>
        Origem da visita *
      </label>
      <select
        id="visitOrigin"
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={
          dark
            ? "w-full rounded-md border border-(--brand-surface-3) bg-(--brand-surface-2) px-3 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
            : "mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-primary focus:outline-none focus:ring-primary"
        }
      >
        <option value="">Selecione…</option>
        {VISIT_ORIGINS.map((origin) => (
          <option key={origin} value={origin}>{VISIT_ORIGIN_LABELS[origin]}</option>
        ))}
      </select>
    </div>
  );
}

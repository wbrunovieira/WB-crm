import Link from "next/link";
import { X } from "lucide-react";
import { buildHref, clearFiltersHref, type ActivitiesSearchParams, type FilterChip } from "@/lib/activities-url";

/** Applied filters as removable chips plus "Limpar filtros". Renders nothing when none applied. */
export function ActiveFilterChips({ params, chips }: { params: ActivitiesSearchParams; chips: FilterChip[] }) {
  if (chips.length === 0) return null;
  return (
    <ul aria-label="Filtros aplicados" className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <li key={chip.key}>
          <Link
            href={buildHref(params, chip.remove)}
            aria-label={`Remover filtro: ${chip.label}`}
            className="group inline-flex h-8 items-center gap-1.5 rounded-full border border-purple-200/40 bg-[rgb(216_180_254/0.14)] pl-3 pr-2 text-sm font-medium text-purple-50 transition-colors duration-150 hover:border-purple-200/70 hover:bg-[rgb(216_180_254/0.26)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none"
          >
            {chip.label}
            <X className="h-3.5 w-3.5 opacity-80 group-hover:opacity-100" aria-hidden />
          </Link>
        </li>
      ))}
      <li>
        <Link
          href={clearFiltersHref(params)}
          className="inline-flex h-8 items-center rounded-full px-3 text-sm font-medium text-gray-100 underline underline-offset-4 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2)"
        >
          Limpar filtros
        </Link>
      </li>
    </ul>
  );
}

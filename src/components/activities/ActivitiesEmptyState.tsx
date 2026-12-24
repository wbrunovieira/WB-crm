import Link from "next/link";
import { clearFiltersHref, STATUS_TABS, getStatus, type ActivitiesSearchParams, type FilterChip } from "@/lib/activities-url";
import { TYPE_META } from "./activity-meta";

interface Props {
  params: ActivitiesSearchParams;
  chips: FilterChip[];
}

/** Empty list: says which filters are applied and offers to clear them. */
export function ActivitiesEmptyState({ params, chips }: Props) {
  const status = STATUS_TABS.find((t) => t.key === getStatus(params))!;
  const applied = [
    ...(getStatus(params) !== "all" ? [status.label.toLowerCase()] : []),
    ...(params.type ? [TYPE_META[params.type]?.label.toLowerCase() ?? params.type] : []),
    ...chips.map((c) => c.label),
  ];
  const hasFilters = chips.length > 0 || !!params.type;

  return (
    <div className="rounded-xl border border-dashed border-white/30 px-6 py-14 text-center">
      <h2 className="text-xl font-semibold text-white">Nenhuma atividade encontrada</h2>
      {applied.length > 0 && (
        <p className="mx-auto mt-2 max-w-xl text-[15px] text-gray-100">
          Filtros aplicados: {applied.join(" · ")}.
        </p>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {hasFilters && (
          <Link
            href={clearFiltersHref(params)}
            className="inline-flex h-11 items-center rounded-lg border border-white/30 px-5 text-[15px] font-medium text-white transition-colors hover:bg-[rgb(255_255_255/0.12)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2)"
          >
            Limpar filtros
          </Link>
        )}
        <Link
          href="/activities/new"
          className="inline-flex h-11 items-center rounded-lg bg-primary px-5 text-[15px] font-semibold text-white transition-colors hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2)"
        >
          Nova atividade
        </Link>
      </div>
    </div>
  );
}

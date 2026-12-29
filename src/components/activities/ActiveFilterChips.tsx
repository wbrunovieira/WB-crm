import { buildHref, clearFiltersHref, type ActivitiesSearchParams, type FilterChip } from "@/lib/activities-url";
import { FilterChipList } from "@/components/shared/filters/FilterChipList";

/** Applied filters as removable chips plus "Limpar filtros". Renders nothing when none applied. */
export function ActiveFilterChips({ params, chips }: { params: ActivitiesSearchParams; chips: FilterChip[] }) {
  return (
    <FilterChipList
      chips={chips.map((c) => ({ key: c.key, label: c.label, href: buildHref(params, c.remove) }))}
      clearHref={clearFiltersHref(params)}
    />
  );
}

import Link from "next/link";
import { STATUS_TABS, clearFiltersHref, getStatus, type DealsSearchParams, type FilterChip } from "@/lib/deals-url";

/** Empty list: says why (which filters) and offers a way out. */
export function DealsEmptyState({ params, chips }: { params: DealsSearchParams; chips: FilterChip[] }) {
  const status = getStatus(params);
  const tab = STATUS_TABS.find((t) => t.key === status)!;
  const hasFilters = chips.length > 0;
  const title = hasFilters
    ? "Nenhum negócio encontrado"
    : status === "open"
      ? "Nenhum negócio aberto"
      : status === "won"
        ? "Nenhum negócio ganho ainda"
        : status === "lost"
          ? "Nenhum negócio perdido"
          : "Nenhum negócio por aqui";
  const applied = [...(status !== "all" ? [tab.label] : []), ...chips.map((c) => c.label)];

  return (
    <div className="rounded-xl border border-dashed border-white/30 px-6 py-14 text-center">
      <h2 className="text-xl font-semibold text-white">{title}</h2>
      <p className="mx-auto mt-2 max-w-xl text-[15px] text-gray-100">
        {hasFilters ? `Filtros aplicados: ${applied.join(" · ")}.` : "Crie um negócio a partir de um lead ou do zero."}
      </p>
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
          href="/deals/new"
          className="inline-flex h-11 items-center rounded-lg bg-primary px-5 text-[15px] font-semibold text-white transition-[filter] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2)"
        >
          Novo negócio
        </Link>
      </div>
    </div>
  );
}

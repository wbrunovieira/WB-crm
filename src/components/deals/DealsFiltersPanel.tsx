"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { LayoutGrid, Rows3 } from "lucide-react";
import type { UserListItem } from "@/hooks/users/use-users";
import { FiltersGroup, FiltersPopover } from "@/components/shared/filters/FiltersPopover";
import { AVAILABLE_CURRENCIES } from "@/lib/utils";
import { VALUE_BUCKETS, buildHref, valueRangeLabel, type ParamChanges } from "@/lib/deals-url";
import { useDisplayCurrency } from "./DealsCurrency";
import { DealsSortSelect } from "./DealsSortSelect";

interface Props {
  view: "list" | "kanban";
  activeCount: number;
  users?: UserListItem[];
  currentUserId?: string;
  pipelines?: { id: string; name: string; isDefault: boolean }[];
  currentPipelineId?: string;
}

const LABEL = "mb-1 block text-sm font-medium text-gray-100";
const SELECT = "field-ctl h-11 w-full rounded-lg border px-3 text-[15px] text-white";

/** Less-used controls: value, owner, pipeline, display options and the totals currency. */
export function DealsFiltersPanel({ view, activeCount, users = [], currentUserId = "", pipelines = [], currentPipelineId }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currency, setCurrency } = useDisplayCurrency();
  const go = (changes: ParamChanges) => router.push(buildHref(searchParams, changes), { scroll: false });

  const valueRange = searchParams.get("valueRange") || "all";
  const valueOptions = [{ value: "all", label: "Todos os valores" }, ...VALUE_BUCKETS];
  if (valueRange !== "all" && !VALUE_BUCKETS.some((b) => b.value === valueRange)) {
    valueOptions.push({ value: valueRange, label: valueRangeLabel(valueRange) } as (typeof valueOptions)[number]);
  }
  const displayMode = searchParams.get("displayMode") === "cards" ? "cards" : "table";

  return (
    <FiltersPopover label="Filtros de negócios" activeCount={activeCount}>
      <FiltersGroup title="Valor">
        <fieldset className="space-y-0.5">
          <legend className="sr-only">Faixa de valor</legend>
          {valueOptions.map((o) => (
            <label key={o.value} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 text-[15px] text-gray-100 transition-colors hover:bg-[rgb(255_255_255/0.08)] hover:text-white">
              <input
                type="radio"
                name="valueRange"
                value={o.value}
                checked={valueRange === o.value}
                onChange={() => go({ valueRange: o.value === "all" ? null : o.value })}
                className="h-4 w-4 accent-(--brand-accent-2)"
              />
              {o.label}
            </label>
          ))}
        </fieldset>
      </FiltersGroup>

      {(users.length > 0 || (view === "kanban" && pipelines.length > 1)) && (
        <FiltersGroup title={users.length > 0 ? "Responsável" : "Pipeline"}>
          <div className="space-y-3">
            {users.length > 0 && (
              <label className="block">
                <span className="sr-only">Responsável</span>
                <select value={searchParams.get("owner") || "all"} onChange={(e) => go({ owner: e.target.value === "all" ? null : e.target.value })} className={SELECT}>
                  <option value="all">Todos</option>
                  <option value="mine">Apenas meus</option>
                  {users.filter((u) => u.id !== currentUserId).map((u) => (
                    <option key={u.id} value={u.id}>Apenas {u.name}</option>
                  ))}
                </select>
              </label>
            )}
            {view === "kanban" && pipelines.length > 1 && (
              <label className="block">
                <span className={users.length > 0 ? LABEL : "sr-only"}>Pipeline</span>
                <select value={currentPipelineId} onChange={(e) => go({ pipelineId: e.target.value })} className={SELECT}>
                  {pipelines.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}{p.isDefault ? " (padrão)" : ""}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </FiltersGroup>
      )}

      <FiltersGroup title="Exibição">
        <div className="space-y-3">
          {view === "list" && (
            <>
              <div className="sm:hidden">
                <DealsSortSelect stacked />
              </div>
              <div>
                <span className={LABEL} id="deals-display-label">Mostrar como</span>
                <div role="radiogroup" aria-labelledby="deals-display-label" className="inline-flex w-full gap-1 rounded-xl border border-white/15 bg-[rgb(0_0_0/0.28)] p-1">
                  {([
                    { key: "table", label: "Tabela", Icon: Rows3 },
                    { key: "cards", label: "Cards", Icon: LayoutGrid },
                  ] as const).map(({ key, label, Icon }) => {
                    const active = displayMode === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => go({ displayMode: key === "table" ? null : key })}
                        className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg text-[15px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none ${
                          active ? "bg-primary text-white ring-1 ring-inset ring-white/25" : "text-gray-100 hover:bg-[rgb(255_255_255/0.12)] hover:text-white"
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden />
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="block">
                <span className={LABEL}>Agrupar por</span>
                <select value={searchParams.get("groupBy") || "none"} onChange={(e) => go({ groupBy: e.target.value === "none" ? null : e.target.value })} className={SELECT}>
                  <option value="none">Nenhum</option>
                  <option value="stage">Estágio</option>
                  <option value="status">Status</option>
                  <option value="value">Valor</option>
                </select>
              </label>
            </>
          )}
          <label className="block">
            <span className={LABEL}>Moeda dos totais</span>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={SELECT}>
              {AVAILABLE_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>{c.symbol} {c.name}</option>
              ))}
            </select>
          </label>
        </div>
      </FiltersGroup>
    </FiltersPopover>
  );
}

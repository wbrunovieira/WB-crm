"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { DealListItem } from "@/types/deal";
import { buildHref, getFocus, type DealStatusKey, type DealsSearchParams } from "@/lib/deals-url";
import { stageBar, summarizeDeals, type StageInfo } from "@/lib/deals-summary";
import { useDisplayCurrency } from "./DealsCurrency";
import { FOCUS_RING, money } from "./deal-parts";


interface Props {
  /** Deals of the list (the figures must match what is listed). */
  deals: DealListItem[];
  /** Same deals before the stage filter, so the bar keeps every stage clickable. */
  barDeals: DealListItem[];
  status: DealStatusKey;
  period: string;
  stages: StageInfo[];
  params: DealsSearchParams;
  /** groupBy=stage already shows the distribution in the group headers. */
  hideBar?: boolean;
  /** Replaces the period text (the month stepper on the Todos tab). */
  periodControl?: React.ReactNode;
}

const SEGMENT_COLORS = ["bg-sky-300", "bg-indigo-300", "bg-violet-300", "bg-fuchsia-300", "bg-teal-300", "bg-emerald-300"];

interface Figure {
  key: string;
  dot?: string;
  label: string;
  count?: number;
  value: string;
  hint?: string;
  secondary?: boolean;
}

/** One surface, two rows: the period's figures and the open pipeline by stage (pipeline order). */
export function DealsSummaryStrip({ deals, barDeals, status, period, stages, params, hideBar = false, periodControl }: Props) {
  const { currency } = useDisplayCurrency();
  // Short viewports (< 820 px tall) fold the stage bar behind a toggle to keep rows visible.
  const [barOpen, setBarOpen] = useState(false);
  const sum = summarizeDeals(deals, currency, stages);
  const bar = stageBar(barDeals.filter((d) => d.status === "open"), currency, stages);
  const showBar = !hideBar && bar.length > 0 && status !== "won" && status !== "lost";
  const fmt = (v: number) => money(Math.round(v), currency);

  const open: Figure = { key: "open", dot: "bg-sky-300", label: "Abertos", count: sum.open.count, value: fmt(sum.open.total), hint: "Soma dos negócios abertos (não dependem do mês)" };
  const won: Figure = { key: "won", dot: "bg-emerald-300", label: "Ganhos", count: sum.won.count, value: fmt(sum.won.total), hint: `Fechados como ganhos · ${period}` };
  const lost: Figure = { key: "lost", dot: "bg-rose-300", label: "Perdidos", count: sum.lost.count, value: fmt(sum.lost.total), hint: `Fechados como perdidos · ${period}` };
  const weighted: Figure = { key: "weighted", label: "Ponderado", value: fmt(sum.open.weighted), hint: "Valor aberto × probabilidade do estágio", secondary: true };
  const rate: Figure | null = sum.winRate === null ? null : { key: "rate", label: "Taxa de ganho", value: `${Math.round(sum.winRate * 100)}%`, hint: "Ganhos ÷ (ganhos + perdidos) no período", secondary: true };
  const ticket: Figure = { key: "ticket", label: "Ticket médio", value: fmt(sum.won.avg), hint: "Média dos negócios ganhos", secondary: true };

  // Quick filters and the stage filter keep open deals only: won/lost would read as a false zero.
  const openOnly = status === "open" || (status === "all" && (!!getFocus(params) || !!params.stageId));
  const figures: Figure[] =
    openOnly ? [open, weighted]
      : status === "won" ? [won, ticket]
        : status === "lost" ? [lost]
          : [open, won, lost, ...(rate ? [rate] : []), weighted];

  const primary = figures.filter((f) => !f.secondary);
  const secondary = figures.filter((f) => f.secondary);

  return (
    <section aria-label="Resumo dos negócios" className="rounded-xl border border-white/12 bg-(--brand-surface) px-3 py-2 sm:px-4">
      <div className="flex flex-wrap items-center gap-y-2">
        <div className="mr-3 max-sm:w-full">
          {periodControl ?? <p className="px-1 text-[15px] font-semibold text-gray-100">{period}</p>}
        </div>
        <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:items-center sm:gap-0">
          {primary.map((f) => (
            <p
              key={f.key}
              title={f.hint}
              className="flex min-w-0 flex-col rounded-lg bg-[rgb(255_255_255/0.05)] px-2.5 py-2 sm:flex-row sm:items-baseline sm:gap-2 sm:rounded-none sm:border-l sm:border-white/10 sm:bg-transparent sm:px-3 sm:py-1 xl:px-4"
            >
              <span className="flex items-center gap-1.5 text-[14px] text-gray-100 sm:text-[15px]">
                <span className={`h-2 w-2 shrink-0 rounded-full ${f.dot}`} aria-hidden />
                {f.label}
              </span>
              <span className="text-xl font-semibold leading-tight tabular-nums text-white sm:text-[17px]">{f.count}</span>
              <span className="truncate text-[14px] font-semibold tabular-nums text-gray-50 sm:text-[17px] sm:text-white">
                {f.value}
              </span>
            </p>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-1 max-xl:w-full xl:gap-x-0 xl:px-0">
          {secondary.map((f) => (
            <p key={f.key} title={f.hint} className="flex items-baseline gap-2 xl:border-l xl:border-white/10 xl:px-4 xl:py-1">
              <span className="text-[15px] text-gray-200">{f.label}</span>
              <span className="text-[17px] font-semibold tabular-nums text-white">{f.value}</span>
            </p>
          ))}
          {showBar && (
            <button
              type="button"
              onClick={() => setBarOpen((o) => !o)}
              aria-expanded={barOpen}
              className={`ml-auto hidden h-9 items-center gap-1.5 rounded-lg px-2.5 text-[15px] font-medium text-gray-100 transition-colors hover:bg-[rgb(255_255_255/0.1)] hover:text-white [@media(max-height:819px)]:sm:inline-flex ${FOCUS_RING}`}
            >
              Por estágio
              <ChevronDown className={`h-4 w-4 transition-transform duration-200 motion-reduce:transition-none ${barOpen ? "rotate-180" : ""}`} aria-hidden />
            </button>
          )}
        </div>
      </div>

      {showBar && (
        <nav
          aria-label="Negócios abertos por estágio"
          className={`mt-2 border-t border-white/10 pt-2 ${barOpen ? "" : "[@media(max-height:819px)]:sm:hidden"}`}
        >
          <ul className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] md:overflow-visible">
            {bar.map((b, i) => {
              const selected = params.stageId === b.stage.id;
              return (
                <li key={b.stage.id} className="shrink-0 md:min-w-max md:shrink md:basis-0" style={{ flexGrow: b.count }}>
                  <Link
                    href={buildHref(params, { stageId: selected ? null : b.stage.id })}
                    scroll={false}
                    aria-current={selected ? "true" : undefined}
                    title={`${b.stage.name}: ${b.count} ${b.count === 1 ? "negócio aberto" : "negócios abertos"}`}
                    className={`group block rounded-lg px-2.5 py-1 transition-colors duration-150 motion-reduce:transition-none ${FOCUS_RING} ${
                      selected ? "bg-[rgb(255_255_255/0.12)] ring-2 ring-white" : "hover:bg-[rgb(255_255_255/0.08)] max-md:bg-[rgb(255_255_255/0.05)]"
                    }`}
                  >
                    <span className="flex items-baseline gap-1.5 whitespace-nowrap text-[15px]">
                      <span className="truncate text-gray-100 group-hover:text-white">{b.stage.name}</span>
                      <span className="font-semibold tabular-nums text-white">{b.count}</span>
                      <span className="text-gray-300" aria-hidden>·</span>
                      <span className="font-semibold tabular-nums text-white">{fmt(b.total)}</span>
                    </span>
                    <span className="mt-1 hidden h-1.5 overflow-hidden rounded-full bg-[rgb(255_255_255/0.08)] md:block" aria-hidden>
                      <span className={`block h-full w-full rounded-full ${SEGMENT_COLORS[i % SEGMENT_COLORS.length]} ${selected ? "" : "opacity-80 group-hover:opacity-100"} transition-opacity`} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </section>
  );
}

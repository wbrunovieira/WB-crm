"use client";

import { useEffect, useId, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { DealListItem } from "@/types/deal";
import { groupDeals, type DealGroup, type StageInfo } from "@/lib/deals-summary";
import { monthName } from "@/lib/deals-url";
import { calculateTotalInCurrency } from "@/lib/utils";
import { DealCard } from "./DealCard";
import { DealRow, DealMobileItem } from "./DealRow";
import { useDisplayCurrency } from "./DealsCurrency";
import { FOCUS_RING, money } from "./deal-parts";

export interface DealsListProps {
  /** Already filtered (focus, stage) and ordered by the page. */
  deals: DealListItem[];
  status: "open" | "won" | "lost" | "all";
  groupBy: string;
  displayMode: string;
  sortBy?: string;
  /** "YYYY-MM" or "all": names the won/lost sections on the Todos tab. */
  month: string;
  today: string;
  stages: StageInfo[];
  isAdmin: boolean;
  currentUserId: string;
  sharedUsersMap: Record<string, { id: string; name: string }[]>;
  /** Chips + sort, shown in the first section header when the list is split into sections. */
  headerExtras?: React.ReactNode;
}

type Section = DealGroup & { collapsible: boolean };

const COLLAPSE_KEY = "deals:collapsed";
const DEFAULT_COLLAPSED: Record<string, boolean> = { won: true, lost: true };

/** Per-viewer collapsed sections (localStorage, never the URL). */
function useCollapsed() {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(DEFAULT_COLLAPSED);
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(COLLAPSE_KEY) ?? "null");
      if (saved && typeof saved === "object") setCollapsed({ ...DEFAULT_COLLAPSED, ...saved });
    } catch {
      /* storage unavailable */
    }
  }, []);
  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        window.localStorage.setItem(COLLAPSE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  return { collapsed, toggle };
}

const SORT_COLUMN: Record<string, { col: string; dir: "ascending" | "descending" }> = {
  "value-desc": { col: "value", dir: "descending" },
  "value-asc": { col: "value", dir: "ascending" },
  title: { col: "title", dir: "ascending" },
  expectedCloseDate: { col: "close", dir: "ascending" },
  updated: { col: "updated", dir: "ascending" },
  next: { col: "next", dir: "ascending" },
};

export function DealsList(props: DealsListProps) {
  const { deals, status, groupBy, displayMode, month, stages } = props;
  const { currency } = useDisplayCurrency();
  const { collapsed, toggle } = useCollapsed();
  // Status sections ("won"/"lost") share keys across tabs; explicit groups are namespaced.
  const keyOf = (key: string) => (groupBy === "stage" || groupBy === "status" || groupBy === "value" ? `${groupBy}:${key}` : key);

  const sections: Section[] = (() => {
    if (groupBy === "stage" || groupBy === "status" || groupBy === "value") {
      return groupDeals(deals, groupBy, currency, stages).map((g) => ({ ...g, collapsible: true }));
    }
    if (status !== "all") {
      return [{ key: "flat", label: "", tone: "neutral", deals, total: 0, collapsible: false }];
    }
    const monthText = month === "all" ? "" : ` em ${monthName(month)}`;
    const part = (key: "open" | "won" | "lost", label: string): Section => {
      const list = deals.filter((d) => d.status === key);
      return { key, label, tone: key, deals: list, total: calculateTotalInCurrency(list, currency), collapsible: key !== "open" };
    };
    return [part("open", "Abertos"), part("won", `Ganhos${monthText}`), part("lost", `Perdidos${monthText}`)].filter((s) => s.deals.length > 0);
  })();

  return (
    <div className="space-y-5">
      {sections.map((s, i) => (
        <DealsSection
          key={s.key}
          extras={i === 0 && s.collapsible === false && s.label ? props.headerExtras : undefined}
          section={s}
          collapsed={s.collapsible && !!collapsed[keyOf(s.key)]}
          onToggle={() => toggle(keyOf(s.key))}
          currency={currency}
          displayMode={displayMode}
          list={props}
        />
      ))}
    </div>
  );
}

const TONE_TEXT: Record<DealGroup["tone"], string> = {
  open: "text-sky-100",
  won: "text-emerald-100",
  lost: "text-rose-100",
  neutral: "text-gray-50",
};
const TONE_DOT: Record<DealGroup["tone"], string> = {
  open: "bg-sky-300",
  won: "bg-emerald-300",
  lost: "bg-rose-300",
  neutral: "bg-gray-300",
};

function DealsSection({ section, collapsed, onToggle, currency, displayMode, list, extras }: {
  section: Section;
  extras?: React.ReactNode;
  collapsed: boolean;
  onToggle: () => void;
  currency: string;
  displayMode: string;
  list: DealsListProps;
}) {
  const bodyId = useId();
  const hasHeader = section.label !== "";
  const heading = (
    <>
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${TONE_DOT[section.tone]}`} aria-hidden />
      <span className={`text-[17px] font-semibold ${TONE_TEXT[section.tone]}`}>{section.label}</span>
      <span className="text-[15px] tabular-nums text-gray-200">{section.deals.length}</span>
      <span className="text-[15px] text-gray-300" aria-hidden>·</span>
      <span className="text-[15px] font-semibold tabular-nums text-white">{money(section.total, currency)}</span>
    </>
  );

  return (
    <section aria-label={hasHeader ? section.label : undefined}>
      {hasHeader && (
        <div className="sticky top-[72px] z-10 -mx-2 mb-1 flex flex-wrap items-center gap-x-4 gap-y-1 bg-(--brand-bg)/95 px-2 py-0.5 backdrop-blur-sm">
          <h2 className="flex">
            {section.collapsible ? (
              <button
                type="button"
                aria-expanded={!collapsed}
                aria-controls={bodyId}
                onClick={onToggle}
                className={`group -ml-2 inline-flex min-h-10 items-center gap-2.5 rounded-lg px-2 transition-colors duration-150 hover:bg-[rgb(255_255_255/0.08)] motion-reduce:transition-none ${FOCUS_RING}`}
              >
                <ChevronRight
                  className={`h-5 w-5 text-gray-200 transition-transform duration-200 ease-out group-hover:text-white motion-reduce:transition-none ${collapsed ? "" : "rotate-90"}`}
                  aria-hidden
                />
                {heading}
              </button>
            ) : (
              <span className="inline-flex min-h-10 items-center gap-2.5">{heading}</span>
            )}
          </h2>
          {extras}
        </div>
      )}

      <div
        id={bodyId}
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${collapsed ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"}`}
        {...(collapsed ? { inert: "" as unknown as boolean } : {})}
      >
        <div className={collapsed ? "overflow-hidden" : ""}>
          {displayMode === "cards" ? (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {section.deals.map((d) => (
                <li key={d.id}>
                  <DealCard deal={d} today={list.today} stages={list.stages} isAdmin={list.isAdmin} currentUserId={list.currentUserId} sharedWith={list.sharedUsersMap[d.id] ?? []} />
                </li>
              ))}
            </ul>
          ) : (
            <>
              <DealsTable deals={section.deals} list={list} />
              <ul className="space-y-2 lg:hidden">
                {section.deals.map((d) => <DealMobileItem key={d.id} deal={d} list={list} />)}
              </ul>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function Th({ col, sortBy, className = "", children }: { col: string; sortBy?: string; className?: string; children: React.ReactNode }) {
  const sorted = SORT_COLUMN[sortBy ?? ""];
  const current = !sortBy ? col === "next" : sorted?.col === col;
  const dir = !sortBy ? "ascending" : sorted?.dir;
  return (
    <th scope="col" aria-sort={current ? dir : undefined} className={`h-9 px-4 text-left text-sm font-medium text-gray-200 ${className}`}>
      {children}
    </th>
  );
}

function DealsTable({ deals, list }: { deals: DealListItem[]; list: DealsListProps }) {
  const { sortBy, status } = list;
  const closed = status === "won" || status === "lost";
  const closeLabel = closed ? "Fechado em" : "Previsão";
  return (
    <div className="hidden rounded-xl border border-white/12 bg-(--brand-surface) lg:block">
      <table className="w-full table-fixed border-collapse">
        <colgroup>
          <col />
          <col className="w-[180px]" />
          <col className="w-[128px]" />
          <col className="w-[230px] xl:w-[264px]" />
          <col className="w-[120px]" />
          <col className="hidden w-[118px] xl:table-column" />
          <col className="w-[60px]" />
        </colgroup>
        <thead>
          <tr className="border-b border-white/10">
            <Th col="title" sortBy={sortBy} className="pl-5">Negócio</Th>
            <Th col="stage" sortBy={sortBy}>Estágio</Th>
            <Th col="value" sortBy={sortBy} className="text-right">Valor</Th>
            <Th col="next" sortBy={closed ? "closed" : sortBy}>{closed ? "Resultado" : "Próxima atividade"}</Th>
            <Th col="close" sortBy={sortBy}>{closeLabel}</Th>
            <Th col="updated" sortBy={sortBy} className="hidden xl:table-cell">Atualizado</Th>
            <th scope="col" className="h-9"><span className="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          {deals.map((d) => <DealRow key={d.id} deal={d} list={list} />)}
        </tbody>
      </table>
    </div>
  );
}

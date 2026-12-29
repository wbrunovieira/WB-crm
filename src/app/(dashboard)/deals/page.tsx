import Link from "next/link";
import { getServerSession } from "next-auth";
import { Plus } from "lucide-react";
import { backendFetch } from "@/lib/backend/client";
import { authOptions } from "@/lib/auth";
import type { DealListItem } from "@/types/deal";
import type { UserListItem } from "@/hooks/users/use-users";
import type { PipelineSummary } from "@/hooks/pipelines/use-pipelines";
import { spToday } from "@/lib/activity-time-windows";
import {
  FILTER_KEYS, FOCUS_OPTIONS, activeFilterChips, buildHref, clearFiltersHref, focusApplies, getFocus,
  getStatus, getView, periodLabel, selectedMonth, toBackendQuery, type DealsSearchParams, type FocusKey,
} from "@/lib/deals-url";
import { matchesFocus, sortDeals, type StageInfo } from "@/lib/deals-summary";
import { FilterChipList } from "@/components/shared/filters/FilterChipList";
import { DealsCurrencyProvider } from "@/components/deals/DealsCurrency";
import { DealActionsProvider } from "@/components/deals/DealActions";
import { DealsStatusTabs } from "@/components/deals/DealsStatusTabs";
import { DealsViewSwitch } from "@/components/deals/DealsViewSwitch";
import { DealsSearch } from "@/components/deals/DealsSearch";
import { DealsQuickFilters } from "@/components/deals/DealsQuickFilters";
import { DealsMonthStepper } from "@/components/deals/DealsMonthStepper";
import { DealsFiltersPanel } from "@/components/deals/DealsFiltersPanel";
import { DealsSummaryStrip } from "@/components/deals/DealsSummaryStrip";
import { DealsSortSelect } from "@/components/deals/DealsSortSelect";
import { DealsList } from "@/components/deals/DealsList";
import { DealsKanban } from "@/components/deals/DealsKanban";
import { DealsEmptyState } from "@/components/deals/DealsEmptyState";
import { DealsErrorState } from "@/components/deals/DealsErrorState";

// Always dynamic so router.refresh() after a stage/status change shows fresh data.
export const dynamic = "force-dynamic";

const COUNT_NOUN: Record<string, [string, string]> = {
  open: ["negócio aberto", "negócios abertos"],
  won: ["negócio ganho", "negócios ganhos"],
  lost: ["negócio perdido", "negócios perdidos"],
  all: ["negócio", "negócios"],
};

export default async function DealsPage({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const session = await getServerSession(authOptions);
  const isAdmin = session?.user?.role === "admin";
  const currentUserId = session?.user?.id || "";

  const params: DealsSearchParams = Object.fromEntries(FILTER_KEYS.filter((k) => searchParams[k]).map((k) => [k, searchParams[k]]));
  const view = getView(params);
  const status = view === "kanban" ? "open" : getStatus(params);
  const today = spToday();

  const [users, pipelines, dealsResult] = await Promise.all([
    isAdmin ? backendFetch<UserListItem[]>("/users").catch(() => [] as UserListItem[]) : Promise.resolve([] as UserListItem[]),
    backendFetch<PipelineSummary[]>("/pipelines").catch(() => [] as PipelineSummary[]),
    backendFetch<DealListItem[]>(`/deals?${toBackendQuery(params)}`).then(
      (deals) => ({ ok: true as const, deals }),
      () => ({ ok: false as const, deals: [] as DealListItem[] }),
    ),
  ]);

  const stages: StageInfo[] = pipelines.flatMap((p) =>
    p.stages.map((s) => ({ id: s.id, name: s.name, order: s.order, probability: s.probability, pipelineId: p.id, pipelineName: p.name })),
  );

  // Kanban shows one pipeline (the requested one, else the default).
  const pipeline = view === "kanban" ? pipelines.find((p) => p.id === params.pipelineId) ?? pipelines.find((p) => p.isDefault) ?? pipelines[0] : undefined;
  const pipelineStages = pipeline ? stages.filter((s) => s.pipelineId === pipeline.id) : stages;

  const fetched = pipeline ? dealsResult.deals.filter((d) => pipelineStages.some((s) => s.id === d.stage.id)) : dealsResult.deals;
  const focus = focusApplies(params) ? getFocus(params) : null;
  const focusCounts = Object.fromEntries(
    FOCUS_OPTIONS.map((o) => [o.key, fetched.filter((d) => matchesFocus(d, o.key, today)).length]),
  ) as Record<FocusKey, number>;
  // The "no activity" shortcut needs the next activity from the API; hide its count when it is absent.
  const hasNextActivityData = fetched.some((d) => d.nextActivity !== undefined) || fetched.length === 0;
  const focused = fetched.filter((d) => matchesFocus(d, focus, today));
  const visible = sortDeals(
    view === "list" && params.stageId ? focused.filter((d) => d.stage.id === params.stageId) : focused,
    params.sortBy,
    today,
  );

  const chips = activeFilterChips(params, {
    ownerLabel: (owner) => (owner === "mine" ? "Apenas meus" : `Apenas ${users.find((u) => u.id === owner)?.name ?? "outro responsável"}`),
    stageLabel: (id) => stages.find((s) => s.id === id)?.name,
  });
  const panelActiveCount = chips.filter((c) => ["valueRange", "owner", "groupBy"].includes(c.key)).length + (params.displayMode === "cards" ? 1 : 0);
  const month = selectedMonth(params, today);
  const [one, many] = COUNT_NOUN[status];
  const countText = dealsResult.ok ? `${visible.length} ${visible.length === 1 ? one : many}` : "";
  const filterChips = (
    <FilterChipList
      chips={chips.map((c) => ({ key: c.key, label: c.label, href: buildHref(params, c.remove) }))}
      clearHref={clearFiltersHref(params)}
    />
  );
  const listExtras = (
    <>
      {filterChips}
      {view === "list" && visible.length > 1 && (
        <div className="ml-auto max-sm:hidden">
          <DealsSortSelect closedOnly={status === "won" || status === "lost"} />
        </div>
      )}
    </>
  );
  // On the Todos tab the "Abertos" section header doubles as the results bar (saves a line).
  const mergeHeader =
    view === "list" && dealsResult.ok && status === "all" && !["stage", "status", "value"].includes(params.groupBy ?? "") &&
    visible.some((d) => d.status === "open");

  return (
    <DealsCurrencyProvider>
      <DealActionsProvider>
        <div className="mx-auto max-w-[1400px] px-4 pb-8 pt-4 sm:px-6 lg:px-8 lg:pt-4">
          <header className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex min-w-0 items-center gap-3 max-lg:w-full">
              <div className="min-w-0">
                <h1 className="text-3xl font-bold text-white">Negócios</h1>
                <p className="mt-0.5 hidden text-[15px] text-gray-100 [@media(min-height:960px)]:block">Acompanhe e avance seus negócios até o fechamento</p>
              </div>
              <Link
                href="/deals/new"
                aria-label="Novo negócio"
                className="ml-auto inline-flex h-11 w-11 items-center justify-center rounded-lg bg-primary text-white ring-1 ring-inset ring-white/25 transition-[filter,transform] duration-150 hover:brightness-110 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none sm:hidden"
              >
                <Plus className="h-5 w-5" aria-hidden />
              </Link>
            </div>
            {view === "list" ? (
              <DealsStatusTabs params={params} className="max-lg:order-3" />
            ) : (
              <p className="text-[17px] font-semibold text-gray-100 max-lg:order-3">
                Negócios abertos{pipeline ? <span className="font-normal text-gray-200"> · {pipeline.name}</span> : null}
              </p>
            )}
            <div className="flex items-center gap-3 max-lg:order-2 lg:ml-auto">
              <DealsViewSwitch params={params} />
              <Link
                href="/deals/new"
                className="hidden h-11 items-center gap-2 rounded-lg bg-primary px-5 text-[15px] font-semibold text-white shadow-sm ring-1 ring-inset ring-white/25 transition-[filter,transform] duration-150 hover:brightness-110 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none motion-reduce:active:scale-100 sm:inline-flex"
              >
                <Plus className="h-5 w-5" aria-hidden />
                Novo negócio
              </Link>
            </div>
          </header>

          <div className="flex flex-wrap items-center gap-3">
            <div className="order-1 min-w-0 flex-1 sm:flex-none">
              <DealsSearch />
            </div>
            {focusApplies(params) && (
              <div className="order-3 max-w-full max-sm:w-full sm:order-2">
                <DealsQuickFilters params={params} counts={hasNextActivityData ? focusCounts : { ...focusCounts, "no-activity": undefined }} />
              </div>
            )}
            <div className="order-2 sm:order-4 sm:ml-auto">
              <DealsFiltersPanel
                view={view}
                activeCount={panelActiveCount}
                users={isAdmin ? users : undefined}
                currentUserId={currentUserId}
                pipelines={pipelines.map((p) => ({ id: p.id, name: p.name, isDefault: p.isDefault }))}
                currentPipelineId={pipeline?.id}
              />
            </div>
          </div>

          {view === "list" && dealsResult.ok && fetched.length > 0 && (
            <div className="mt-3">
              <DealsSummaryStrip
                deals={visible}
                barDeals={focused}
                status={status}
                period={periodLabel(params, today)}
                stages={stages}
                params={params}
                hideBar={params.groupBy === "stage"}
                periodControl={status === "all" ? <DealsMonthStepper month={month} today={today} /> : undefined}
              />
            </div>
          )}

          {mergeHeader ? (
            <p className="sr-only" aria-live="polite">{countText}</p>
          ) : (
            <div className="mb-2 mt-4 flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2">
              <p className="text-[17px] font-semibold text-white" aria-live="polite">{countText}</p>
              {listExtras}
            </div>
          )}
          {mergeHeader && <div className="mt-3" />}

          {!dealsResult.ok || (view === "kanban" && !pipeline) ? (
            <DealsErrorState />
          ) : visible.length === 0 && view === "list" ? (
            <DealsEmptyState params={params} chips={chips} />
          ) : view === "kanban" ? (
            <DealsKanban deals={visible} stages={pipelineStages} pipelineName={pipeline?.name ?? ""} today={today} />
          ) : (
            <DealsList
              deals={visible}
              status={status}
              groupBy={params.groupBy ?? "none"}
              displayMode={params.displayMode ?? "table"}
              sortBy={params.sortBy}
              month={month}
              today={today}
              stages={stages}
              isAdmin={isAdmin}
              currentUserId={currentUserId}
              sharedUsersMap={isAdmin ? await loadSharedUsers(visible) : {}}
              headerExtras={mergeHeader ? listExtras : undefined}
            />
          )}
        </div>
      </DealActionsProvider>
    </DealsCurrencyProvider>
  );
}

async function loadSharedUsers(deals: DealListItem[]): Promise<Record<string, { id: string; name: string }[]>> {
  if (deals.length === 0) return {};
  return backendFetch<Record<string, { id: string; name: string }[]>>(
    `/shared-entities/batch?entityType=deal&entityIds=${deals.map((d) => d.id).join(",")}`,
  ).catch(() => ({}));
}

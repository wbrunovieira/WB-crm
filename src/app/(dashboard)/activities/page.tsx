import Link from "next/link";
import { getServerSession } from "next-auth";
import { CalendarDays, Plus } from "lucide-react";
import { backendFetch } from "@/lib/backend/client";
import { authOptions } from "@/lib/auth";
import type { Activity } from "@/types/activity";
import type { ContactSummary } from "@/types/contact";
import type { UserListItem } from "@/hooks/users/use-users";
import { spToday } from "@/lib/activity-time-windows";
import { activeFilterChips, activePreset, canGroupByDay, type ActivitiesSearchParams } from "@/lib/activities-url";
import { ActivitiesStatusTabs } from "@/components/activities/ActivitiesStatusTabs";
import { ActivitiesTypeChips } from "@/components/activities/ActivitiesTypeChips";
import { ActivitiesToolbar } from "@/components/activities/ActivitiesToolbar";
import { ActiveFilterChips } from "@/components/activities/ActiveFilterChips";
import { ActivityList } from "@/components/activities/ActivityList";
import { ActivitiesEmptyState } from "@/components/activities/ActivitiesEmptyState";

// Sempre dinâmico: desliga o cache do fetch para que router.refresh() (ex.: após
// excluir uma atividade) reflita os dados frescos sem o usuário recarregar.
export const dynamic = "force-dynamic";

export default async function ActivitiesPage({
  searchParams,
}: {
  searchParams: ActivitiesSearchParams;
}) {
  const session = await getServerSession(authOptions);
  const isAdmin = session?.user?.role === "admin";
  const currentUserId = session?.user?.id || "";

  // Default to pending (completed=false) when no status filter is specified
  const hasStatusFilter = searchParams.completed !== undefined || searchParams.outcome !== undefined;
  const effectiveCompleted = hasStatusFilter ? searchParams.completed : "false";

  const qs = new URLSearchParams();
  if (searchParams.type) qs.set("type", searchParams.type);
  if (effectiveCompleted && effectiveCompleted !== "all") qs.set("completed", effectiveCompleted);
  if (searchParams.sortBy) qs.set("sortBy", searchParams.sortBy);
  if (searchParams.owner) qs.set("owner", searchParams.owner);
  if (searchParams.dateFrom) qs.set("dateFrom", searchParams.dateFrom);
  if (searchParams.dateTo) qs.set("dateTo", searchParams.dateTo);
  if (searchParams.showArchived === "true") qs.set("includeArchivedLeads", "true");
  if (searchParams.outcome) qs.set("outcome", searchParams.outcome);
  if (searchParams.leadSearch) qs.set("leadSearch", searchParams.leadSearch);
  if (searchParams.segment) qs.set("segment", searchParams.segment);
  if (searchParams.city) qs.set("city", searchParams.city);
  if (searchParams.state) qs.set("state", searchParams.state);
  if (searchParams.timeFrom) qs.set("timeFrom", searchParams.timeFrom);
  if (searchParams.timeTo) qs.set("timeTo", searchParams.timeTo);

  const activities = await backendFetch<Activity[]>(`/activities${qs.toString() ? `?${qs}` : ""}`).catch(() => []);

  // Fetch available data for the modal
  const [deals, contacts, leads, partners, users, segments] = await Promise.all([
    backendFetch<{ id: string; title: string }[]>("/deals").catch(() => []),
    backendFetch<ContactSummary[]>("/contacts").catch(() => []),
    backendFetch<{ leads: { id: string; businessName: string }[] }>("/leads?isProspect=false&isArchived=false&pageSize=200").then(r => r.leads).catch(() => []),
    backendFetch<{ id: string; name: string }[]>("/partners").catch(() => []),
    backendFetch<UserListItem[]>('/users').catch(() => [] as UserListItem[]),
    backendFetch<string[]>("/leads/segments").catch(() => [] as string[]),
  ]);

  const availableData = {
    deals: deals.map(d => ({ id: d.id, title: d.title })),
    contacts: contacts.map(c => ({ id: c.id, name: c.name })),
    leads: leads.map(l => ({ id: l.id, businessName: l.businessName })),
    partners: partners.map(p => ({ id: p.id, name: p.name })),
  };

  const today = spToday();
  const chips = activeFilterChips(searchParams, {
    today,
    ownerLabel: (owner) =>
      owner === "mine" ? "Apenas meus" : `Apenas ${users.find((u) => u.id === owner)?.name ?? "outro responsável"}`,
  });
  // Filters that only live inside the "Filtros" popover (the rest are visible in the toolbar).
  const panelActiveCount = chips.filter(
    (c) =>
      ["segment", "city", "state", "showArchived", "owner", "sortBy"].includes(c.key) ||
      (c.key === "date" && !activePreset(searchParams, today)),
  ).length;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">Atividades</h1>
          <p className="mt-1 text-[15px] text-gray-100">Gerencie suas tarefas e compromissos</p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/activities/calendar"
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/30 px-4 text-[15px] font-medium text-gray-100 transition-colors duration-150 hover:border-white/50 hover:bg-[rgb(255_255_255/0.1)] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none"
          >
            <CalendarDays className="h-[18px] w-[18px]" aria-hidden />
            Calendário
          </Link>
          <Link
            href="/activities/new"
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-[15px] font-semibold text-white shadow-sm ring-1 ring-inset ring-white/25 transition-[filter,transform] duration-150 hover:brightness-110 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none motion-reduce:active:scale-100"
          >
            <Plus className="h-5 w-5" aria-hidden />
            Nova atividade
          </Link>
        </div>
      </header>

      <div className="space-y-4">
        <ActivitiesStatusTabs params={searchParams} />
        <ActivitiesTypeChips params={searchParams} />
        <ActivitiesToolbar
          params={searchParams}
          today={today}
          segments={segments}
          panelActiveCount={panelActiveCount}
          users={isAdmin ? users : undefined}
          currentUserId={currentUserId}
        />
      </div>

      <div className="mb-4 mt-6 flex flex-wrap items-center gap-x-4 gap-y-2" aria-live="polite">
        <p className="text-[17px] font-semibold text-white">
          {activities.length} {activities.length === 1 ? "atividade" : "atividades"}
        </p>
        <ActiveFilterChips params={searchParams} chips={chips} />
      </div>

      {activities.length === 0 ? (
        <ActivitiesEmptyState params={searchParams} chips={chips} />
      ) : (
        <ActivityList
          activities={activities}
          today={today}
          grouped={canGroupByDay(searchParams.sortBy)}
          isAdmin={isAdmin}
          currentUserId={currentUserId}
          availableData={availableData}
        />
      )}
    </div>
  );
}

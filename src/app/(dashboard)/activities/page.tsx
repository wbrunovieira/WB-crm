import { backendFetch } from "@/lib/backend/client";
import type { Activity } from "@/types/activity";
import type { ContactSummary } from "@/types/contact";
import type { UserListItem } from "@/hooks/users/use-users";
import Link from "next/link";
import { formatDate } from "@/lib/utils";
import ActivityTypeIcon from "@/components/activities/ActivityTypeIcon";
import ToggleCompletedButton from "@/components/activities/ToggleCompletedButton";
import DeleteActivityButton from "@/components/activities/DeleteActivityButton";
import PurgeActivityButton from "@/components/activities/PurgeActivityButton";
import { ActivitiesSortSelect } from "@/components/activities/ActivitiesSortSelect";
import { ActivitiesDateFilter } from "@/components/activities/ActivitiesDateFilter";
import { ActivitiesTimeFilter } from "@/components/activities/ActivitiesTimeFilter";
import { ActivitiesLeadFilters } from "@/components/activities/ActivitiesLeadFilters";
import { ShowArchivedToggle } from "@/components/activities/ShowArchivedToggle";
import { ActivitiesLeadSearch } from "@/components/activities/ActivitiesLeadSearch";
import { OwnerFilter } from "@/components/shared/OwnerFilter";
import { OwnerBadge } from "@/components/shared/OwnerBadge";
import { ActivityOutcomeButtons } from "@/components/activities/ActivityOutcomeButtons";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import WhatsAppActivityLog from "@/components/whatsapp/WhatsAppActivityLog";
import { ActivityDescriptionExpand } from "@/components/activities/ActivityDescriptionExpand";

// Sempre dinâmico: desliga o cache do fetch para que router.refresh() (ex.: após
// excluir uma atividade) reflita os dados frescos sem o usuário recarregar.
export const dynamic = "force-dynamic";

// Generate consistent color for cadence name
const CADENCE_COLORS = [
  { border: "border-purple-400", badge: "bg-purple-100 text-purple-800" },
  { border: "border-cyan-400", badge: "bg-cyan-100 text-cyan-800" },
  { border: "border-emerald-400", badge: "bg-emerald-100 text-emerald-800" },
  { border: "border-orange-400", badge: "bg-orange-100 text-orange-800" },
  { border: "border-pink-400", badge: "bg-pink-100 text-pink-800" },
  { border: "border-sky-400", badge: "bg-sky-100 text-sky-800" },
  { border: "border-lime-400", badge: "bg-lime-100 text-lime-800" },
  { border: "border-violet-400", badge: "bg-violet-100 text-violet-800" },
];

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function getCadenceBorderColor(name: string): string {
  return CADENCE_COLORS[hashString(name) % CADENCE_COLORS.length].border;
}

function getCadenceBadgeColor(name: string): string {
  return CADENCE_COLORS[hashString(name) % CADENCE_COLORS.length].badge;
}

export default async function ActivitiesPage({
  searchParams,
}: {
  searchParams: { type?: string; completed?: string; sortBy?: string; owner?: string; dateFrom?: string; dateTo?: string; showArchived?: string; outcome?: string; leadSearch?: string; segment?: string; city?: string; state?: string; timeFrom?: string; timeTo?: string };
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

  return (
    <div className="p-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Atividades</h1>
          <p className="mt-2 text-gray-600">
            Gerencie suas tarefas e compromissos
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/activities/calendar"
            className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            📅 Calendário
          </Link>
          <Link
            href="/activities/new"
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-blue-600"
          >
            Nova Atividade
          </Link>
        </div>
      </div>

      <div className="mb-6 space-y-4">
        {/* Status Filters */}
        <div className="flex flex-wrap gap-2">
          {([
            { href: "/activities?completed=all",    label: "Todas",      isActive: searchParams.completed === "all",                                              active: "border-primary bg-primary/10 text-primary ring-2 ring-primary/30 ring-offset-1",    inactive: "border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50" },
            { href: "/activities?completed=false",  label: "Pendentes",  isActive: searchParams.completed === "false" || (!searchParams.completed && !searchParams.outcome), active: "border-blue-500 bg-blue-50 text-blue-700 ring-2 ring-blue-200 ring-offset-1",      inactive: "border-gray-200 bg-white text-gray-600 hover:border-blue-200 hover:bg-blue-50/50" },
            { href: "/activities?completed=true",   label: "Concluídas", isActive: searchParams.completed === "true",                                             active: "border-green-500 bg-green-50 text-green-700 ring-2 ring-green-200 ring-offset-1",    inactive: "border-gray-200 bg-white text-gray-600 hover:border-green-200 hover:bg-green-50/50" },
            { href: "/activities?outcome=failed",   label: "Falhadas",   isActive: searchParams.outcome === "failed",                                             active: "border-red-500 bg-red-50 text-red-700 ring-2 ring-red-200 ring-offset-1",          inactive: "border-gray-200 bg-white text-gray-600 hover:border-red-200 hover:bg-red-50/50" },
            { href: "/activities?outcome=skipped",  label: "Puladas",    isActive: searchParams.outcome === "skipped",                                            active: "border-amber-500 bg-amber-50 text-amber-700 ring-2 ring-amber-200 ring-offset-1",   inactive: "border-gray-200 bg-white text-gray-600 hover:border-amber-200 hover:bg-amber-50/50" },
          ] as const).map(({ href, label, isActive, active, inactive }) => (
            <Link
              key={href}
              href={href}
              className={`inline-flex items-center gap-1.5 rounded-md border px-4 py-2 text-sm font-medium transition-all ${isActive ? active : inactive}`}
            >
              {isActive && (
                <svg className="h-3.5 w-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                </svg>
              )}
              {label}
            </Link>
          ))}
        </div>

        {/* Type Filters and Sort */}
        <div className="flex items-center justify-between">
          <div className="flex flex-wrap gap-2">
            {([
              { type: "call",      label: "Ligações",  active: "border-violet-500 bg-violet-50 text-violet-700 ring-2 ring-violet-200 ring-offset-1",    inactive: "border-gray-200 bg-white text-gray-600 hover:border-violet-200 hover:bg-violet-50/50" },
              { type: "meeting",   label: "Reuniões",  active: "border-purple-500 bg-purple-50 text-purple-700 ring-2 ring-purple-200 ring-offset-1",     inactive: "border-gray-200 bg-white text-gray-600 hover:border-purple-200 hover:bg-purple-50/50" },
              { type: "email",     label: "E-mails",   active: "border-green-500 bg-green-50 text-green-700 ring-2 ring-green-200 ring-offset-1",         inactive: "border-gray-200 bg-white text-gray-600 hover:border-green-200 hover:bg-green-50/50" },
              { type: "task",      label: "Tarefas",   active: "border-orange-500 bg-orange-50 text-orange-700 ring-2 ring-orange-200 ring-offset-1",     inactive: "border-gray-200 bg-white text-gray-600 hover:border-orange-200 hover:bg-orange-50/50" },
              { type: "whatsapp",  label: "WhatsApp",  active: "border-emerald-500 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-200 ring-offset-1", inactive: "border-gray-200 bg-white text-gray-600 hover:border-emerald-200 hover:bg-emerald-50/50" },
              { type: "physical_visit", label: "Visitas",   active: "border-red-500 bg-red-50 text-red-700 ring-2 ring-red-200 ring-offset-1",                 inactive: "border-gray-200 bg-white text-gray-600 hover:border-red-200 hover:bg-red-50/50" },
              { type: "instagram_dm", label: "Instagram", active: "border-pink-500 bg-pink-50 text-pink-700 ring-2 ring-pink-200 ring-offset-1",             inactive: "border-gray-200 bg-white text-gray-600 hover:border-pink-200 hover:bg-pink-50/50" },
            ] as const).map(({ type, label, active, inactive }) => (
              <Link
                key={type}
                href={`/activities?type=${type}`}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium transition-all ${searchParams.type === type ? active : inactive}`}
              >
                <ActivityTypeIcon type={type} className="h-4 w-4" />
                <span>{label}</span>
              </Link>
            ))}
          </div>

          {/* Date Filter, Sort, Owner */}
          <div className="flex flex-wrap items-center justify-end gap-4">
            <ActivitiesLeadFilters segments={segments} />
            <ActivitiesLeadSearch />
            <ShowArchivedToggle />
            <ActivitiesDateFilter />
            <ActivitiesTimeFilter />
            <ActivitiesSortSelect />
            {isAdmin && users.length > 0 && (
              <OwnerFilter users={users} currentUserId={currentUserId} />
            )}
          </div>
        </div>
      </div>

      {/* Activity Counter */}
      <div className="mb-4 flex items-center gap-2">
        <span className="inline-flex items-center rounded-lg bg-purple-100 px-3 py-1.5 text-sm font-semibold text-purple-800">
          {activities.length} {activities.length === 1 ? "atividade" : "atividades"}
        </span>
        {(searchParams.type || searchParams.completed || searchParams.dateFrom || searchParams.dateTo || searchParams.owner || searchParams.showArchived || searchParams.outcome || searchParams.leadSearch || searchParams.segment || searchParams.city || searchParams.state || searchParams.timeFrom || searchParams.timeTo) && (
          <span className="text-sm text-gray-500">com os filtros aplicados</span>
        )}
      </div>

      <div className="space-y-4">
        {activities.map((activity) => {
          // Determine border color: failed/skipped take priority, then cadence color
          const cadenceName = activity.cadenceActivity?.leadCadence?.cadence?.name;
          const cadenceBorderColor = cadenceName
            ? getCadenceBorderColor(cadenceName)
            : "";
          const borderClass = activity.failedAt
            ? "border-l-4 border-red-400"
            : activity.skippedAt
              ? "border-l-4 border-amber-400"
              : cadenceBorderColor
                ? `border-l-4 ${cadenceBorderColor}`
                : "";

          return (
          <div
            key={activity.id}
            className={`rounded-lg bg-white p-6 shadow-sm transition-all hover:shadow-md ${borderClass}`}
          >
            <div className="flex items-start gap-6">
              {/* Date Badge on Left */}
              <div className={`flex flex-col items-center justify-center rounded-lg px-4 py-3 min-w-[80px] ${
                activity.dueDate
                  ? "bg-blue-50 border-2 border-blue-200"
                  : "bg-gray-50 border-2 border-gray-200"
              }`}>
                {activity.dueDate ? (
                  <>
                    <span className="text-2xl font-bold text-blue-700">
                      {new Date(activity.dueDate).getDate()}
                    </span>
                    <span className="text-xs font-medium text-blue-600 uppercase">
                      {new Date(activity.dueDate).toLocaleDateString("pt-BR", { month: "short" })}
                    </span>
                    <span className="text-xs text-blue-500">
                      {new Date(activity.dueDate).getFullYear()}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-lg font-bold text-gray-400">--</span>
                    <span className="text-[10px] font-medium text-gray-400 uppercase">Sem data</span>
                  </>
                )}
              </div>

              <div className="flex items-start gap-4 flex-1">
                <ToggleCompletedButton
                  activityId={activity.id}
                  completed={activity.completed}
                  dealId={activity.dealId}
                  contactId={activity.contactId}
                  leadId={activity.leadId}
                  partnerId={activity.partnerId}
                  previousActivity={{
                    type: activity.type,
                    subject: activity.subject,
                    description: activity.description,
                    dealId: activity.dealId,
                    dealTitle: activity.deal?.title,
                    contactId: activity.contactId,
                    contactName: activity.contact?.name,
                    contactIds: activity.contactIds,
                    leadId: activity.leadId,
                    leadName: activity.lead?.businessName,
                    partnerId: activity.partnerId,
                    partnerName: activity.partner?.name,
                  }}
                  availableData={availableData}
                />
                <div className="flex-1">
                  <div className="flex items-center gap-3 flex-wrap">
                    <ActivityTypeIcon type={activity.type} />
                    <Link
                      href={`/activities/${activity.id}`}
                      className="text-lg font-semibold text-gray-900 hover:text-primary"
                    >
                      {activity.subject}
                    </Link>
                    {isAdmin && activity.owner && (
                      <OwnerBadge
                        ownerName={activity.owner.name}
                        isCurrentUser={activity.owner.id === currentUserId}
                      />
                    )}
                    {activity.completed && (
                      <span className="rounded-full bg-green-100 px-2 py-1 text-xs font-semibold text-green-800">
                        Concluída{activity.completedAt && ` em ${formatDate(activity.completedAt)}`}
                      </span>
                    )}
                    {activity.failedAt && (
                      <span className="rounded-full bg-red-100 px-2 py-1 text-xs font-semibold text-red-800">
                        Falhou
                      </span>
                    )}
                    {activity.skippedAt && (
                      <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-800">
                        Pulada
                      </span>
                    )}
                    {activity.cadenceActivity?.leadCadence?.cadence && (
                      <span className={`rounded-full px-2 py-1 text-xs font-semibold ${getCadenceBadgeColor(activity.cadenceActivity.leadCadence.cadence.name)}`}>
                        {activity.cadenceActivity.leadCadence.cadence.name}
                      </span>
                    )}
                    {activity.cadenceActivity?.leadCadence?.cadence?.icp && (
                      <span className="rounded-full bg-indigo-100 px-2 py-1 text-xs font-semibold text-indigo-800">
                        {activity.cadenceActivity.leadCadence.cadence.icp.name}
                      </span>
                    )}
                  </div>

                  {activity.description && (
                    activity.type === "whatsapp" ? (
                      <div className="mt-2 rounded-xl border border-[#25D366]/20 bg-[#f0fdf4] p-3">
                        <WhatsAppActivityLog
                          activityId={activity.id}
                          description={activity.description}
                          previewCount={3}
                        />
                      </div>
                    ) : (
                      <ActivityDescriptionExpand description={activity.description} />
                    )
                  )}

                  {activity.failReason && (
                    <p className="mt-1 text-sm text-red-600">
                      Motivo: {activity.failReason}
                    </p>
                  )}
                  {activity.skipReason && (
                    <p className="mt-1 text-sm text-amber-600">
                      Motivo: {activity.skipReason}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap gap-4 text-sm text-gray-500">
                    {activity.dueDate && (
                      <div className="flex items-center gap-1">
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                          />
                        </svg>
                        <span>
                          Vencimento: {formatDate(activity.dueDate)}
                        </span>
                      </div>
                    )}

                    {activity.deal && (
                      <Link
                        href={`/deals/${activity.deal.id}`}
                        className="flex items-center gap-1 hover:text-primary"
                      >
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                          />
                        </svg>
                        <span>{activity.deal.title}</span>
                      </Link>
                    )}

                    {activity.contact && (
                      <Link
                        href={`/contacts/${activity.contact.id}`}
                        className="flex items-center gap-1 hover:text-primary"
                      >
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                          />
                        </svg>
                        <span>{activity.contact.name}</span>
                      </Link>
                    )}

                    {activity.lead && (
                      <Link
                        href={`/leads/${activity.lead.id}`}
                        className="flex items-center gap-1 hover:text-primary"
                      >
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                          />
                        </svg>
                        <span>{activity.lead.businessName}</span>
                      </Link>
                    )}

                    {activity.lead?.segment?.trim() && (
                      <span
                        className="inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700"
                        title="Segmento do lead"
                      >
                        {activity.lead.segment.trim()}
                      </span>
                    )}

                    {(activity.lead?.city || activity.lead?.state) && (
                      <span className="text-xs text-gray-500" title="Cidade do lead">
                        {[activity.lead.city, activity.lead.state].filter(Boolean).join(" - ")}
                      </span>
                    )}

                    {activity.partner && (
                      <Link
                        href={`/partners/${activity.partner.id}`}
                        className="flex items-center gap-1 hover:text-primary"
                      >
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                          />
                        </svg>
                        <span>{activity.partner.name}</span>
                      </Link>
                    )}

                    {activity.deal?.organization && (
                      <Link
                        href={`/organizations/${activity.deal.organization.id}`}
                        className="flex items-center gap-1 hover:text-primary"
                      >
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                          />
                        </svg>
                        <span>{activity.deal.organization.name}</span>
                      </Link>
                    )}

                    {activity.organization && activity.organization.id !== activity.deal?.organization?.id && (
                      <Link
                        href={`/organizations/${activity.organization.id}`}
                        className="flex items-center gap-1 hover:text-primary"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                        </svg>
                        <span>{activity.organization.name}</span>
                      </Link>
                    )}

                    {activity.contact?.organization && !activity.deal?.organization && (
                      <Link
                        href={`/organizations/${activity.contact.organization.id}`}
                        className="flex items-center gap-1 hover:text-primary"
                      >
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                          />
                        </svg>
                        <span>{activity.contact.organization.name}</span>
                      </Link>
                    )}

                    {activity.contact?.partner && !activity.partner && (
                      <Link
                        href={`/partners/${activity.contact.partner.id}`}
                        className="flex items-center gap-1 hover:text-primary"
                      >
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                          />
                        </svg>
                        <span>{activity.contact.partner.name}</span>
                      </Link>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2 ml-auto">
                  <ActivityOutcomeButtons
                    activityId={activity.id}
                    completed={activity.completed}
                    failedAt={activity.failedAt}
                    skippedAt={activity.skippedAt}
                  />
                  <Link
                    href={`/activities/${activity.id}/edit`}
                    className="text-gray-600 hover:text-primary"
                    title="Editar"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                      <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                    </svg>
                  </Link>
                  <DeleteActivityButton activityId={activity.id} />
                  {isAdmin && <PurgeActivityButton activityId={activity.id} />}
                </div>
              </div>
            </div>
          </div>
          );
        })}
      </div>

      {activities.length === 0 && (
        <div className="mt-8 rounded-lg border-2 border-dashed border-gray-300 p-12 text-center">
          <h3 className="text-lg font-medium text-gray-900">
            Nenhuma atividade encontrada
          </h3>
          <p className="mt-2 text-gray-500">
            Comece criando sua primeira atividade.
          </p>
          <Link
            href="/activities/new"
            className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-blue-600"
          >
            Nova Atividade
          </Link>
        </div>
      )}
    </div>
  );
}

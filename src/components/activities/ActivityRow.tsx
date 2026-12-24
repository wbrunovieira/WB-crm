import Link from "next/link";
import { Building2, Briefcase, User, Users } from "lucide-react";
import type { Activity } from "@/types/activity";
import { formatDate } from "@/lib/utils";
import { dueParts, isOverdue, isPending } from "@/lib/activities-url";
import ActivityTypeIcon from "./ActivityTypeIcon";
import ToggleCompletedButton from "./ToggleCompletedButton";
import { ActivityRowMenu } from "./ActivityRowMenu";
import { ActivityDescriptionExpand } from "./ActivityDescriptionExpand";
import { typeMeta } from "./activity-meta";
import { OwnerBadge } from "@/components/shared/OwnerBadge";
import WhatsAppActivityLog from "@/components/whatsapp/WhatsAppActivityLog";

export type AvailableData = {
  deals: { id: string; title: string }[];
  contacts: { id: string; name: string }[];
  leads: { id: string; businessName: string }[];
  partners: { id: string; name: string }[];
};

interface Props {
  activity: Activity;
  today: string;
  /** Flat lists (no day headers) need the date on each row; grouped lists only the time. */
  showDate: boolean;
  isAdmin: boolean;
  currentUserId: string;
  availableData: AvailableData;
}

const LINK =
  "inline-flex items-center gap-1.5 rounded text-[15px] text-gray-100 transition-colors hover:text-white hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2)";

const PILL = "inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-medium";

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function ActivityRow({ activity: a, today, showDate, isAdmin, currentUserId, availableData }: Props) {
  const meta = typeMeta(a.type);
  const parts = a.dueDate ? dueParts(a.dueDate) : null;
  const overdue = isOverdue(a, today);
  const isToday = parts?.day === today && isPending(a);
  const overdueDays = overdue && parts ? daysBetween(parts.day, today) : 0;

  const accent = a.failedAt ? "bg-rose-400" : a.skippedAt ? "bg-amber-400" : a.completed ? "bg-emerald-400/70" : overdue ? "bg-rose-400" : isToday ? "bg-purple-300" : "bg-transparent";

  const org = a.deal?.organization ?? a.organization ?? a.contact?.organization ?? null;
  const partner = a.partner ?? a.contact?.partner ?? null;
  const location = [a.lead?.city, a.lead?.state].filter(Boolean).join(" - ");
  const segment = a.lead?.segment?.trim();
  const cadence = a.cadenceActivity?.leadCadence?.cadence;
  const [, mm, dd] = (parts?.day ?? "").split("-");
  const weekday = parts
    ? new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" }).format(new Date(`${parts.day}T00:00:00Z`)).replace(".", "")
    : "";

  return (
    <li
      className={`group relative flex items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors duration-150 motion-reduce:transition-none sm:gap-4 ${
        overdue ? "border-rose-300/30" : "border-white/12"
      } bg-(--brand-surface) hover:border-white/30 hover:bg-[color-mix(in_srgb,var(--brand-surface)_90%,#d8b4fe)] focus-within:border-white/30`}
    >
      <span className={`absolute inset-y-3 left-0 w-1 rounded-r-full ${accent}`} aria-hidden />

      <div className="flex h-11 w-11 shrink-0 items-center justify-center">
        <ToggleCompletedButton
          activityId={a.id}
          completed={a.completed}
          dealId={a.dealId}
          contactId={a.contactId}
          leadId={a.leadId}
          partnerId={a.partnerId}
          previousActivity={{
            type: a.type, subject: a.subject, description: a.description,
            dealId: a.dealId, dealTitle: a.deal?.title,
            contactId: a.contactId, contactName: a.contact?.name, contactIds: a.contactIds,
            leadId: a.leadId, leadName: a.lead?.businessName,
            partnerId: a.partnerId, partnerName: a.partner?.name,
          }}
          availableData={availableData}
        />
      </div>

      {/* When */}
      <div className={`hidden shrink-0 text-center sm:block ${showDate ? "w-14" : "w-12"}`}>
        {showDate && parts ? (
          <>
            <div className="text-sm font-medium capitalize text-gray-200">{weekday}</div>
            <div className="text-2xl font-bold leading-none text-white tabular-nums">{dd}</div>
            <div className="text-sm text-gray-200">/{mm}</div>
          </>
        ) : null}
        {parts?.time ? (
          <div className={`${showDate ? "mt-1 text-sm" : "pt-1 text-[17px]"} font-semibold tabular-nums ${isToday ? "text-purple-100" : "text-gray-100"}`}>{parts.time}</div>
        ) : !showDate ? (
          <div className="pt-1 text-[17px] text-gray-300" aria-label="Sem horário">–</div>
        ) : null}
        {!parts && <div className="pt-1 text-sm text-gray-300">Sem data</div>}
      </div>

      {/* What / who */}
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2.5">
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${meta.tint} ${meta.text}`} title={meta.label}>
            <ActivityTypeIcon type={a.type} className="h-[18px] w-[18px]" inheritColor />
          </span>
          <Link
            href={`/activities/${a.id}`}
            className="min-w-0 break-words text-[17px] font-semibold text-white sm:truncate hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2)"
            title={a.subject}
          >
            {a.subject}
          </Link>
          {isAdmin && a.owner && <OwnerBadge ownerName={a.owner.name} isCurrentUser={a.owner.id === currentUserId} />}
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
          {parts?.time && <span className="text-[15px] font-semibold tabular-nums text-gray-100 sm:hidden">{parts.time}</span>}
          {overdue && (
            <span className={`${PILL} bg-[rgb(251_113_133/0.18)] text-rose-100`}>
              Atrasada · {overdueDays} {overdueDays === 1 ? "dia" : "dias"}
            </span>
          )}
          {showDate && isToday && !overdue && <span className={`${PILL} bg-[rgb(216_180_254/0.2)] text-purple-50`}>Hoje</span>}
          {a.completed && <span className={`${PILL} bg-[rgb(52_211_153/0.16)] text-emerald-100`}>Concluída{a.completedAt ? ` em ${formatDate(a.completedAt)}` : ""}</span>}
          {a.failedAt && <span className={`${PILL} bg-[rgb(251_113_133/0.18)] text-rose-100`}>Falhou</span>}
          {a.skippedAt && <span className={`${PILL} bg-[rgb(251_191_36/0.16)] text-amber-100`}>Pulada</span>}

          {a.lead && (
            <Link href={`/leads/${a.lead.id}`} className={`${LINK} font-medium`}>
              <Building2 className="h-4 w-4 text-gray-200" aria-hidden />
              {a.lead.businessName}
            </Link>
          )}
          {location && <span className="text-[15px] text-gray-200">{location}</span>}
          {segment && <span className={`${PILL} bg-[rgb(129_140_248/0.18)] text-indigo-100`} title="Segmento do lead">{segment}</span>}
          {a.deal && (
            <Link href={`/deals/${a.deal.id}`} className={LINK}>
              <Briefcase className="h-4 w-4 text-gray-200" aria-hidden />
              {a.deal.title}
            </Link>
          )}
          {a.contact && (
            <Link href={`/contacts/${a.contact.id}`} className={LINK}>
              <User className="h-4 w-4 text-gray-200" aria-hidden />
              {a.contact.name}
            </Link>
          )}
          {org && (!a.lead || org.name !== a.lead.businessName) && (
            <Link href={`/organizations/${org.id}`} className={LINK}>
              <Building2 className="h-4 w-4 text-gray-200" aria-hidden />
              {org.name}
            </Link>
          )}
          {partner && (
            <Link href={`/partners/${partner.id}`} className={LINK}>
              <Users className="h-4 w-4 text-gray-200" aria-hidden />
              {partner.name}
            </Link>
          )}
          {cadence && <span className={`${PILL} bg-[rgb(255_255_255/0.1)] text-gray-100`} title="Cadência">{cadence.name}{cadence.icp ? ` · ${cadence.icp.name}` : ""}</span>}
        </div>

        {(a.failReason || a.skipReason) && (
          <p className={`mt-1.5 text-[15px] ${a.failReason ? "text-rose-200" : "text-amber-200"}`}>Motivo: {a.failReason ?? a.skipReason}</p>
        )}

        {a.description &&
          (a.type === "whatsapp" ? (
            <ActivityDescriptionExpand label="Ver conversa">
              <div className="mt-2 max-w-3xl rounded-xl border border-[#25D366]/20 bg-[#f0fdf4] p-3">
                <WhatsAppActivityLog activityId={a.id} description={a.description} previewCount={3} />
              </div>
            </ActivityDescriptionExpand>
          ) : (
            <ActivityDescriptionExpand description={a.description} />
          ))}
      </div>

      <ActivityRowMenu activityId={a.id} pending={isPending(a)} isAdmin={isAdmin} subject={a.subject} />
    </li>
  );
}

"use client";

import Link from "next/link";
import { CalendarPlus, Handshake } from "lucide-react";
import type { DealListItem } from "@/types/deal";
import { relativeDueLabel, type DealSignals } from "@/lib/deals-summary";
import ActivityTypeIcon from "@/components/activities/ActivityTypeIcon";
import { typeMeta } from "@/components/activities/activity-meta";
import { useDealActions } from "./DealActions";

/** "R$ 9.150" for whole values, "R$ 1.357,35" otherwise; always the deal's own currency. */
export function money(value: number, currency = "BRL"): string {
  const whole = Math.round(value * 100) % 100 === 0;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: currency || "BRL",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(value);
}

/** Left accent bar colour per signal tone (never animated). */
export const ACCENT: Record<DealSignals["tone"], string> = {
  alert: "bg-rose-400",
  stalled: "bg-amber-400",
  won: "bg-emerald-400/70",
  none: "bg-transparent",
};

export const FOCUS_RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2)";

const SUB_LINK = `rounded truncate text-gray-200 transition-colors hover:text-white hover:underline underline-offset-4 ${FOCUS_RING}`;

/** "{empresa} · {contato}" — company from org, lead or partner; the name once when both match. */
export function Counterparty({ deal, className = "", stacked = false }: { deal: DealListItem; className?: string; stacked?: boolean }) {
  const company = deal.organization
    ? { href: `/organizations/${deal.organization.id}`, name: deal.organization.name, partner: false }
    : deal.lead
      ? { href: `/leads/${deal.lead.id}`, name: deal.lead.businessName, partner: false }
      : deal.partner
        ? { href: `/partners/${deal.partner.id}`, name: deal.partner.name, partner: true }
        : null;
  const contact = deal.contact && deal.contact.name.trim().toLowerCase() !== company?.name.trim().toLowerCase() ? deal.contact : null;
  if (!company && !contact) return <span className={`text-[15px] text-gray-300 ${className}`}>Sem empresa ou contato</span>;

  if (stacked) {
    return (
      <span className={`flex min-w-0 flex-col text-[14px] leading-5 ${className}`}>
        {company && (
          <span className="flex min-w-0 items-center gap-1.5">
            <Link href={company.href} className={`${SUB_LINK} min-w-0`} title={company.name}>{company.name}</Link>
            {company.partner && <span className="shrink-0 rounded-full bg-[rgb(216_180_254/0.16)] px-2 py-px text-[13px] font-medium text-purple-100">parceiro</span>}
          </span>
        )}
        {contact && <Link href={`/contacts/${contact.id}`} className={`${SUB_LINK} min-w-0 self-start max-w-full`} title={contact.name}>{contact.name}</Link>}
      </span>
    );
  }

  return (
    <span className={`flex min-w-0 items-center gap-1.5 text-[15px] ${className}`}>
      {company && (
        <Link href={company.href} className={`${SUB_LINK} min-w-0 shrink`} title={company.name}>
          {company.name}
        </Link>
      )}
      {company?.partner && (
        <span className="shrink-0 rounded-full bg-[rgb(216_180_254/0.16)] px-2 py-px text-[13px] font-medium text-purple-100">parceiro</span>
      )}
      {company && contact && <span className="shrink-0 text-gray-300" aria-hidden>·</span>}
      {contact && (
        <Link href={`/contacts/${contact.id}`} className={`${SUB_LINK} min-w-0 shrink-[2]`} title={contact.name}>
          {contact.name}
        </Link>
      )}
    </span>
  );
}

export function ReferralPill({ partner }: { partner: { id: string; name: string } }) {
  return (
    <Link
      href={`/partners/${partner.id}`}
      title="Negócio indicado por parceiro"
      className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-[rgb(251_191_36/0.16)] px-2 py-0.5 text-[13px] font-medium text-amber-100 transition-colors hover:bg-[rgb(251_191_36/0.26)] ${FOCUS_RING}`}
    >
      <Handshake className="h-3.5 w-3.5" aria-hidden />
      Indicação: {partner.name}
    </Link>
  );
}

/**
 * Next pending activity (type icon, subject, relative due date, "Atrasada"), or an
 * "Agendar" button when the API says the open deal has none. Nothing while unknown.
 */
export function NextActivity({ deal, signals, today, compact = false }: { deal: DealListItem; signals: DealSignals; today: string; compact?: boolean }) {
  const actions = useDealActions();
  const a = deal.nextActivity;

  if (a) {
    const meta = typeMeta(a.type);
    const overdue = signals.activityOverdue;
    return (
      <Link
        href={`/activities/${a.id}`}
        title={a.subject}
        onPointerDown={(e) => e.stopPropagation()}
        className={`group/act flex min-w-0 items-center gap-2 rounded-md text-[15px] transition-colors ${FOCUS_RING}`}
      >
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${meta.tint} ${meta.text}`}>
          <ActivityTypeIcon type={a.type} className="h-4 w-4" inheritColor />
        </span>
        {compact ? (
          <span className="min-w-0 truncate leading-5 text-[14px]">
            <span className={`tabular-nums ${overdue ? "font-semibold text-rose-200" : "font-medium text-gray-50"}`}>
              {a.dueDate ? relativeDueLabel(a.dueDate, today) : "sem data"}
              {overdue && " · Atrasada"}
            </span>
            <span className="text-gray-200 group-hover/act:text-white"> · {a.subject}</span>
          </span>
        ) : (
          <span className="min-w-0">
            <span className="block truncate leading-5 text-gray-100 group-hover/act:text-white group-hover/act:underline underline-offset-4">{a.subject}</span>
            <span className={`block truncate leading-5 tabular-nums text-[14px] ${overdue ? "font-medium text-rose-200" : "text-gray-200"}`}>
              {a.dueDate ? relativeDueLabel(a.dueDate, today) : "sem data"}
              {overdue && a.dueDate && <span className="ml-1.5">· Atrasada</span>}
            </span>
          </span>
        )}
      </Link>
    );
  }

  if (deal.status === "open" && deal.nextActivity === null) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          actions.schedule(deal);
        }}
        onPointerDown={(e) => e.stopPropagation()}
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg bg-[rgb(251_113_133/0.16)] px-3 text-sm font-medium text-rose-100 transition-[background-color,transform] duration-150 hover:bg-[rgb(251_113_133/0.28)] hover:text-white active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 ${FOCUS_RING}`}
        title="Sem próxima atividade: agendar"
      >
        <CalendarPlus className="h-4 w-4" aria-hidden />
        Agendar
      </button>
    );
  }

  return <span className="text-[15px] text-gray-300">—</span>;
}

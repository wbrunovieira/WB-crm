"use client";

import Link from "next/link";
import { Trophy, XCircle } from "lucide-react";
import type { DealListItem } from "@/types/deal";
import { EntityAccessBadges } from "@/components/shared/EntityAccessBadges";
import { dateOnly, dealSignals, idleLabel, shortDate, spDay, type StageInfo } from "@/lib/deals-summary";
import { DealStageSelect } from "./DealStageSelect";
import { DealRowMenu } from "./DealRowMenu";
import { ACCENT, Counterparty, FOCUS_RING, NextActivity, ReferralPill, money } from "./deal-parts";

/** What a row needs from the list. */
export interface RowContext {
  today: string;
  stages: StageInfo[];
  isAdmin: boolean;
  currentUserId: string;
  sharedUsersMap: Record<string, { id: string; name: string }[]>;
}

function valueClass(status: string) {
  return status === "won" ? "text-emerald-200" : status === "lost" ? "text-gray-300" : "text-white";
}

/** Date column: expected close for open deals (rose + "vencida" when past), close date for won/lost. */
function CloseDate({ deal, today, overdue }: { deal: DealListItem; today: string; overdue: boolean }) {
  if (deal.status !== "open") {
    return deal.closedAt ? <span className="tabular-nums text-gray-100">{shortDate(spDay(deal.closedAt))}</span> : <span className="text-gray-300">—</span>;
  }
  if (!deal.expectedCloseDate) return <span className="text-gray-300">—</span>;
  const day = dateOnly(deal.expectedCloseDate);
  return (
    <span className={`tabular-nums ${overdue ? "font-medium text-rose-200" : day === today ? "text-white" : "text-gray-100"}`}>
      {shortDate(day)}
      {overdue && <span className="block text-[14px] font-normal">vencida</span>}
    </span>
  );
}

function ClosedStatus({ status }: { status: string }) {
  return status === "won" ? (
    <span className="inline-flex items-center gap-1.5 text-[15px] font-medium text-emerald-200"><Trophy className="h-4 w-4" aria-hidden />Ganho</span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-[15px] font-medium text-rose-200"><XCircle className="h-4 w-4" aria-hidden />Perdido</span>
  );
}

function TitleLine({ deal, list, clamp = false }: { deal: DealListItem; list: RowContext; clamp?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Link
        href={`/deals/${deal.id}`}
        title={deal.title}
        className={`min-w-0 rounded text-base font-semibold leading-6 text-white hover:underline underline-offset-4 ${clamp ? "line-clamp-2" : "truncate"} ${FOCUS_RING}`}
      >
        {deal.title}
      </Link>
      {deal.referredByPartner && <ReferralPill partner={deal.referredByPartner} />}
      {list.isAdmin && deal.owner && (
        <span className="shrink-0">
          <EntityAccessBadges
            owner={{ id: deal.owner.id, name: deal.owner.name || "" }}
            sharedWith={list.sharedUsersMap[deal.id] ?? []}
            currentUserId={list.currentUserId}
            compact
          />
        </span>
      )}
    </div>
  );
}

export function DealRow({ deal, list }: { deal: DealListItem; list: RowContext }) {
  const s = dealSignals(deal, list.today);
  const created = new Date(deal.createdAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return (
    <tr className="group border-b border-white/8 transition-colors duration-150 last:border-b-0 hover:bg-[color-mix(in_srgb,var(--brand-surface)_88%,#d8b4fe)] focus-within:bg-[color-mix(in_srgb,var(--brand-surface)_92%,#d8b4fe)] motion-reduce:transition-none">
      <td className="relative py-[7px] pl-5 pr-4 align-middle">
        <span className={`absolute inset-y-2.5 left-0 w-1 rounded-r-full ${ACCENT[s.tone]}`} aria-hidden />
        <TitleLine deal={deal} list={list} />
        <Counterparty deal={deal} className="leading-5" />
      </td>
      <td className="px-4 py-[7px] align-middle">
        <DealStageSelect dealId={deal.id} currentStageId={deal.stage.id} currentStageName={deal.stage.name} stages={list.stages} dealTitle={deal.title} />
      </td>
      <td className={`px-4 py-[7px] text-right align-middle text-base font-semibold tabular-nums ${valueClass(deal.status)}`}>
        {money(deal.value, deal.currency)}
      </td>
      <td className="px-4 py-[7px] align-middle">
        {deal.status === "open" ? <NextActivity deal={deal} signals={s} today={list.today} /> : <ClosedStatus status={deal.status} />}
      </td>
      <td className="px-4 py-[7px] align-middle text-[15px]">
        <CloseDate deal={deal} today={list.today} overdue={s.closeOverdue} />
      </td>
      <td className="hidden px-4 py-[7px] align-middle text-[15px] xl:table-cell" title={`Criado em ${created}`}>
        <span className={`tabular-nums ${s.stalled ? "font-medium text-amber-200" : "text-gray-100"}`}>
          {idleLabel(s.idleDays)}
        </span>
        {s.stalled && <span className="block text-[14px] text-amber-200">parado</span>}
      </td>
      <td className="py-[7px] pr-3 align-middle">
        <DealRowMenu deal={deal} className="flex justify-end" />
      </td>
    </tr>
  );
}

/** Below 1024 px each deal is a stacked item instead of a table row. */
export function DealMobileItem({ deal, list }: { deal: DealListItem; list: RowContext }) {
  const s = dealSignals(deal, list.today);
  return (
    <li className="relative rounded-xl border border-white/12 bg-(--brand-surface) py-3 pl-4 pr-2 transition-colors duration-150 hover:border-white/25 motion-reduce:transition-none">
      <span className={`absolute inset-y-3 left-0 w-1 rounded-r-full ${ACCENT[s.tone]}`} aria-hidden />
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <TitleLine deal={deal} list={list} clamp />
          <p className={`mt-1 text-base font-semibold tabular-nums ${valueClass(deal.status)}`}>{money(deal.value, deal.currency)}</p>
        </div>
        <DealRowMenu deal={deal} />
      </div>
      <Counterparty deal={deal} className="mt-1 pr-2" />
      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 pr-2">
        <DealStageSelect dealId={deal.id} currentStageId={deal.stage.id} currentStageName={deal.stage.name} stages={list.stages} dealTitle={deal.title} />
        {deal.status === "open" ? <NextActivity deal={deal} signals={s} today={list.today} compact /> : <ClosedStatus status={deal.status} />}
      </div>
      {(s.closeOverdue || s.stalled) && (
        <p className="mt-2 flex flex-wrap gap-x-3 pr-2 text-[14px]">
          {s.closeOverdue && deal.expectedCloseDate && <span className="text-rose-200">Previsão vencida em {shortDate(dateOnly(deal.expectedCloseDate))}</span>}
          {s.stalled && <span className="text-amber-200">Parado {idleLabel(s.idleDays)}</span>}
        </p>
      )}
    </li>
  );
}

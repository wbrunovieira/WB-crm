"use client";

import Link from "next/link";
import type { DealListItem } from "@/types/deal";
import { EntityAccessBadges } from "@/components/shared/EntityAccessBadges";
import { dateOnly, dealSignals, idleLabel, shortDate, type StageInfo } from "@/lib/deals-summary";
import { DealStageSelect } from "./DealStageSelect";
import { DealRowMenu } from "./DealRowMenu";
import { ACCENT, Counterparty, FOCUS_RING, NextActivity, ReferralPill, money } from "./deal-parts";

interface DealCardProps {
  deal: DealListItem;
  today: string;
  stages: StageInfo[];
  isAdmin?: boolean;
  currentUserId?: string;
  sharedWith?: { id: string; name: string }[];
}

/** Cards mode of the deals list: same tokens, signals and actions as the table row. */
export function DealCard({ deal, today, stages, isAdmin = false, currentUserId = "", sharedWith = [] }: DealCardProps) {
  const s = dealSignals(deal, today);
  const valueClass = deal.status === "won" ? "text-emerald-200" : deal.status === "lost" ? "text-gray-300" : "text-white";

  return (
    <article className="relative flex h-full flex-col rounded-xl border border-white/12 bg-(--brand-surface) p-4 pl-5 transition-[border-color,background-color] duration-150 hover:border-white/25 hover:bg-[color-mix(in_srgb,var(--brand-surface)_90%,#d8b4fe)] motion-reduce:transition-none">
      <span className={`absolute inset-y-4 left-0 w-1 rounded-r-full ${ACCENT[s.tone]}`} aria-hidden />
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Link href={`/deals/${deal.id}`} title={deal.title} className={`line-clamp-2 rounded text-base font-semibold text-white hover:underline underline-offset-4 ${FOCUS_RING}`}>
            {deal.title}
          </Link>
          <p className={`mt-1 text-lg font-semibold tabular-nums ${valueClass}`}>{money(deal.value, deal.currency)}</p>
        </div>
        <DealRowMenu deal={deal} />
      </div>

      <Counterparty deal={deal} className="mt-1" />
      {(deal.referredByPartner || (isAdmin && deal.owner)) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {deal.referredByPartner && <ReferralPill partner={deal.referredByPartner} />}
          {isAdmin && deal.owner && (
            <EntityAccessBadges owner={{ id: deal.owner.id, name: deal.owner.name || "" }} sharedWith={sharedWith} currentUserId={currentUserId} compact />
          )}
        </div>
      )}

      <div className="mt-auto space-y-3 pt-4">
        <DealStageSelect dealId={deal.id} currentStageId={deal.stage.id} currentStageName={deal.stage.name} stages={stages} dealTitle={deal.title} />
        {deal.status === "open" && <NextActivity deal={deal} signals={s} today={today} />}
        <p className="flex flex-wrap gap-x-3 text-[14px] text-gray-200">
          {deal.status === "open" && deal.expectedCloseDate && (
            <span className={s.closeOverdue ? "font-medium text-rose-200" : ""}>
              Previsão {shortDate(dateOnly(deal.expectedCloseDate))}{s.closeOverdue ? " · vencida" : ""}
            </span>
          )}
          <span className={s.stalled ? "font-medium text-amber-200" : ""}>Atualizado {idleLabel(s.idleDays)}{s.stalled ? " · parado" : ""}</span>
        </p>
      </div>
    </article>
  );
}

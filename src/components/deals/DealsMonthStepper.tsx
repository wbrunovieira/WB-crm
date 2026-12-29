"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buildHref, monthLabel, monthOf, shiftMonth } from "@/lib/deals-url";

const STEP =
  "flex h-9 w-9 rounded-md items-center justify-center text-gray-100 transition-colors duration-150 hover:bg-[rgb(255_255_255/0.12)] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none";

/** ‹ Dezembro 2026 › — which month's won/lost deals the Todos tab includes. */
/** Borderless, sized to sit inside the summary strip as its period label. */
export function DealsMonthStepper({ month, today }: { month: string; today: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const current = monthOf(today);
  const options = Array.from({ length: 12 }, (_, i) => shiftMonth(current, -i));
  if (month !== "all" && !options.includes(month)) options.push(month);
  const hrefFor = (m: string) => buildHref(searchParams, { closedMonth: m === current ? null : m });

  return (
    <div className="inline-flex h-9 items-center gap-0.5">
      {month === "all" ? (
        <span className={`${STEP} cursor-default opacity-40`} aria-hidden><ChevronLeft className="h-5 w-5" /></span>
      ) : (
        <Link href={hrefFor(shiftMonth(month, -1))} scroll={false} aria-label="Mês anterior" className={STEP}>
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </Link>
      )}
      <label className="relative flex h-9 items-center">
        <span className="sr-only">Ganhos e perdidos do mês</span>
        <select
          value={month}
          onChange={(e) => router.push(hrefFor(e.target.value), { scroll: false })}
          className="month-select h-9 cursor-pointer appearance-none rounded-md bg-transparent px-2 text-center text-[15px] font-semibold text-white"
        >
          {options.map((m) => (
            <option key={m} value={m}>{monthLabel(m)}</option>
          ))}
          <option value="all">Todos os meses</option>
        </select>
      </label>
      {month === "all" || month >= current ? (
        <span className={`${STEP} cursor-default opacity-40`} aria-hidden><ChevronRight className="h-5 w-5" /></span>
      ) : (
        <Link href={hrefFor(shiftMonth(month, 1))} scroll={false} aria-label="Próximo mês" className={STEP}>
          <ChevronRight className="h-5 w-5" aria-hidden />
        </Link>
      )}
    </div>
  );
}

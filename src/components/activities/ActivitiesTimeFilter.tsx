"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { TIME_PERIODS, currentPeriod, spToday } from "@/lib/activity-time-windows";
import { buildHref } from "@/lib/activities-url";

/** Compact segmented control: "Agora" (today + current period) and Manhã/Tarde/Noite. */
export function ActivitiesTimeFilter() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const timeFrom = searchParams.get("timeFrom");
  const timeTo = searchParams.get("timeTo");
  const today = spToday();
  const now = currentPeriod();

  const apply = (changes: Record<string, string | null>) => router.push(buildHref(searchParams, changes));

  const activeKey = TIME_PERIODS.find((p) => p.from === timeFrom && p.to === timeTo)?.key;
  const isNow =
    activeKey === now.key && searchParams.get("dateFrom") === today && searchParams.get("dateTo") === today;

  const seg = (active: boolean) =>
    `inline-flex h-9 items-center rounded-lg px-3 text-[15px] font-medium transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none ${
      active ? "bg-primary text-white ring-1 ring-inset ring-white/25" : "text-gray-100 hover:bg-[rgb(255_255_255/0.12)] hover:text-white"
    }`;

  return (
    <div role="group" aria-label="Período do dia" className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[rgb(0_0_0/0.28)] p-1">
      <button
        type="button"
        aria-pressed={isNow}
        onClick={() =>
          isNow
            ? apply({ dateFrom: null, dateTo: null, timeFrom: null, timeTo: null })
            : apply({ dateFrom: today, dateTo: today, timeFrom: now.from, timeTo: now.to })
        }
        className={seg(isNow)}
        title={`Hoje, ${now.label.toLowerCase()}`}
      >
        Agora
      </button>
      {TIME_PERIODS.map((p) => (
        <button
          key={p.key}
          type="button"
          aria-pressed={activeKey === p.key}
          onClick={() => apply(activeKey === p.key ? { timeFrom: null, timeTo: null } : { timeFrom: p.from, timeTo: p.to })}
          className={seg(activeKey === p.key)}
          title={`${p.from} às ${p.to === "24:00" ? "00:00" : p.to}`}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}

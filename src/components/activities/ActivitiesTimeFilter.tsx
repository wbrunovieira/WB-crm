"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { TIME_PERIODS, currentPeriod, spToday } from "@/lib/activity-time-windows";

/** "Agora" (today + the current period) and Manhã/Tarde/Noite chips. */
export function ActivitiesTimeFilter() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const timeFrom = searchParams.get("timeFrom");
  const timeTo = searchParams.get("timeTo");
  const today = spToday();
  const now = currentPeriod();

  const apply = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    router.push(`/activities?${params.toString()}`);
  };

  const activeKey = TIME_PERIODS.find((p) => p.from === timeFrom && p.to === timeTo)?.key;
  const isNow =
    activeKey === now.key &&
    searchParams.get("dateFrom") === today &&
    searchParams.get("dateTo") === today;

  const chip = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
      active ? "bg-primary text-white" : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
    }`;

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={() =>
          isNow
            ? apply({ dateFrom: null, dateTo: null, timeFrom: null, timeTo: null })
            : apply({ dateFrom: today, dateTo: today, timeFrom: now.from, timeTo: now.to })
        }
        className={chip(isNow)}
        title={`Hoje, ${now.label.toLowerCase()}`}
      >
        Agora
      </button>
      {TIME_PERIODS.map((p) => (
        <button
          key={p.key}
          onClick={() => (activeKey === p.key ? apply({ timeFrom: null, timeTo: null }) : apply({ timeFrom: p.from, timeTo: p.to }))}
          className={chip(activeKey === p.key)}
          title={`${p.from} às ${p.to === "24:00" ? "00:00" : p.to}`}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}

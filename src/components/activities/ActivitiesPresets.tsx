import Link from "next/link";
import { CalendarDays, CalendarClock, CalendarRange } from "lucide-react";
import { activePreset, buildHref, presetChanges, type ActivitiesSearchParams, type DatePreset } from "@/lib/activities-url";

const PRESETS: { key: DatePreset; label: string; Icon: typeof CalendarDays }[] = [
  { key: "today", label: "Hoje", Icon: CalendarDays },
  { key: "overdue", label: "Atrasadas", Icon: CalendarClock },
  { key: "week", label: "Esta semana", Icon: CalendarRange },
];

/** Quick date presets. Clicking the active one removes the date range. */
export function ActivitiesPresets({ params, today }: { params: ActivitiesSearchParams; today: string }) {
  const current = activePreset(params, today);
  return (
    <div role="group" aria-label="Atalhos de data" className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[rgb(0_0_0/0.28)] p-1">
      {PRESETS.map(({ key, label, Icon }) => {
        const active = current === key;
        return (
          <Link
            key={key}
            href={buildHref(params, active ? { dateFrom: null, dateTo: null } : presetChanges(key, today))}
            aria-pressed={active}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[15px] font-medium transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none ${
              active
                ? "bg-primary text-white ring-1 ring-inset ring-white/25"
                : "text-gray-100 hover:bg-[rgb(255_255_255/0.12)] hover:text-white"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </div>
  );
}

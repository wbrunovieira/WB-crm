import Link from "next/link";
import { AlarmClock, CalendarCheck, CalendarX, Hourglass } from "lucide-react";
import { FOCUS_OPTIONS, buildHref, getFocus, type DealsSearchParams, type FocusKey } from "@/lib/deals-url";

const ICON: Record<FocusKey, typeof AlarmClock> = {
  "no-activity": AlarmClock,
  "overdue-close": CalendarX,
  "closing-month": CalendarCheck,
  stalled: Hourglass,
};

/** The daily questions as one-click filters. Clicking the active one turns it off. */
export function DealsQuickFilters({ params, counts }: { params: DealsSearchParams; counts?: Partial<Record<FocusKey, number>> }) {
  const current = getFocus(params);
  return (
    <div
      role="group"
      aria-label="Atalhos"
      className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-white/15 bg-[rgb(0_0_0/0.28)] p-1 [scrollbar-width:none]"
    >
      {FOCUS_OPTIONS.map(({ key, label }) => {
        const active = current === key;
        const Icon = ICON[key];
        const count = counts?.[key];
        return (
          <Link
            key={key}
            href={buildHref(params, { focus: active ? null : key })}
            aria-pressed={active}
            scroll={false}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[15px] font-medium transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none ${
              active ? "bg-primary text-white ring-1 ring-inset ring-white/25" : "text-gray-100 hover:bg-[rgb(255_255_255/0.12)] hover:text-white"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {label}
            {count !== undefined && count > 0 && (
              <span className={`tabular-nums ${active ? "text-white/90" : "text-gray-300"}`}>{count}</span>
            )}
          </Link>
        );
      })}
    </div>
  );
}

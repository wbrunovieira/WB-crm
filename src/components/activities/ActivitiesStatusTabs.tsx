import Link from "next/link";
import { STATUS_TABS, buildHref, getStatus, type ActivitiesSearchParams } from "@/lib/activities-url";

const DOT: Record<string, string> = {
  pending: "bg-sky-300",
  completed: "bg-emerald-300",
  failed: "bg-rose-300",
  skipped: "bg-amber-300",
  all: "bg-gray-300",
};

/** Primary navigation of the page: one segmented control, selected tab filled. */
export function ActivitiesStatusTabs({ params }: { params: ActivitiesSearchParams }) {
  const current = getStatus(params);
  return (
    <nav
      aria-label="Status das atividades"
      className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-white/15 bg-[rgb(0_0_0/0.28)] p-1"
    >
      {STATUS_TABS.map((tab) => {
        const active = tab.key === current;
        return (
          <Link
            key={tab.key}
            href={buildHref(params, tab.changes)}
            aria-current={active ? "page" : undefined}
            className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-lg px-4 text-[15px] font-medium transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none ${
              active
                ? "bg-primary text-white shadow-sm ring-1 ring-inset ring-white/25"
                : "text-gray-100 hover:bg-[rgb(255_255_255/0.12)] hover:text-white"
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${DOT[tab.key]}`} aria-hidden />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

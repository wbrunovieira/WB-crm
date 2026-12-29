import { STATUS_TABS, buildHref, getStatus, type DealsSearchParams } from "@/lib/deals-url";
import { SegmentedNav } from "@/components/shared/filters/SegmentedNav";

const DOT: Record<string, string> = {
  open: "bg-sky-300",
  won: "bg-emerald-300",
  lost: "bg-rose-300",
  all: "bg-gray-300",
};

/** Abertos · Ganhos · Perdidos · Todos (no param = Todos, as old bookmarks expect). */
export function DealsStatusTabs({ params, className }: { params: DealsSearchParams; className?: string }) {
  return (
    <SegmentedNav
      label="Status dos negócios"
      current={getStatus(params)}
      className={className}
      fillOnPhone
      items={STATUS_TABS.map((t) => ({ key: t.key, label: t.label, href: buildHref(params, t.changes), dot: DOT[t.key] }))}
    />
  );
}

import { STATUS_TABS, buildHref, getStatus, type ActivitiesSearchParams } from "@/lib/activities-url";
import { SegmentedNav } from "@/components/shared/filters/SegmentedNav";

const DOT: Record<string, string> = {
  pending: "bg-sky-300",
  completed: "bg-emerald-300",
  failed: "bg-rose-300",
  skipped: "bg-amber-300",
  all: "bg-gray-300",
};

/** Primary navigation of the page: one segmented control, selected tab filled. */
export function ActivitiesStatusTabs({ params }: { params: ActivitiesSearchParams }) {
  return (
    <SegmentedNav
      label="Status das atividades"
      current={getStatus(params)}
      items={STATUS_TABS.map((tab) => ({ key: tab.key, label: tab.label, href: buildHref(params, tab.changes), dot: DOT[tab.key] }))}
    />
  );
}

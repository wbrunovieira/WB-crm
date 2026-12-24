import { ActivitiesLeadSearch } from "./ActivitiesLeadSearch";
import { ActivitiesPresets } from "./ActivitiesPresets";
import { ActivitiesTimeFilter } from "./ActivitiesTimeFilter";
import { ActivitiesFiltersPanel } from "./ActivitiesFiltersPanel";
import type { ActivitiesSearchParams } from "@/lib/activities-url";
import type { UserListItem } from "@/hooks/users/use-users";

interface Props {
  params: ActivitiesSearchParams;
  today: string;
  segments: string[];
  /** Applied filters that live inside the panel (badge on the "Filtros" button). */
  panelActiveCount: number;
  users?: UserListItem[];
  currentUserId?: string;
}

/** One tidy row: search · date presets · period of day · "Filtros" popover. */
export function ActivitiesToolbar({ params, today, segments, panelActiveCount, users, currentUserId }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
      <div className="order-1 min-w-0 flex-1 sm:flex-none">
        <ActivitiesLeadSearch />
      </div>
      <div className="order-3 flex w-full flex-wrap gap-3 sm:contents">
        <div className="sm:order-2">
          <ActivitiesPresets params={params} today={today} />
        </div>
        <div className="sm:order-3">
          <ActivitiesTimeFilter />
        </div>
      </div>
      <div className="order-2 sm:order-4 sm:ml-auto">
        <ActivitiesFiltersPanel segments={segments} activeCount={panelActiveCount} users={users} currentUserId={currentUserId} />
      </div>
    </div>
  );
}

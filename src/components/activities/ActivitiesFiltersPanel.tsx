"use client";

import type { UserListItem } from "@/hooks/users/use-users";
import { FiltersGroup, FiltersPopover } from "@/components/shared/filters/FiltersPopover";
import { ActivitiesLeadFilters } from "./ActivitiesLeadFilters";
import { ActivitiesDateFilter } from "./ActivitiesDateFilter";
import { ActivitiesSortSelect } from "./ActivitiesSortSelect";
import { ActivitiesOwnerSelect } from "./ActivitiesOwnerSelect";
import { ShowArchivedToggle } from "./ShowArchivedToggle";

interface Props {
  segments: string[];
  /** Number of applied filters hidden in this panel (shown as a badge). */
  activeCount: number;
  users?: UserListItem[];
  currentUserId?: string;
}

/** "Filtros" button + popover with the less-used filters, grouped and labelled. */
export function ActivitiesFiltersPanel({ segments, activeCount, users = [], currentUserId = "" }: Props) {
  return (
    <FiltersPopover label="Filtros de atividades" activeCount={activeCount}>
      <FiltersGroup title="Lead">
        <ActivitiesLeadFilters segments={segments} />
      </FiltersGroup>
      <FiltersGroup title="Datas">
        <ActivitiesDateFilter />
      </FiltersGroup>
      <FiltersGroup title="Exibição">
        <div className="space-y-3">
          <ActivitiesSortSelect />
          {users.length > 0 && <ActivitiesOwnerSelect users={users} currentUserId={currentUserId} />}
          <ShowArchivedToggle />
        </div>
      </FiltersGroup>
    </FiltersPopover>
  );
}

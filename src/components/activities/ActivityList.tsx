import type { Activity } from "@/types/activity";
import { groupByDay } from "@/lib/activities-url";
import { ActivityRow, type AvailableData } from "./ActivityRow";

interface Props {
  activities: Activity[];
  today: string;
  /** false → flat list (non date-driven sort). */
  grouped: boolean;
  isAdmin: boolean;
  currentUserId: string;
  availableData: AvailableData;
}

const TONE = {
  overdue: "text-rose-200",
  today: "text-purple-100",
  normal: "text-gray-100",
} as const;

/** The list itself: day-grouped with sticky headers, or flat when the sort is not date-driven. */
export function ActivityList({ activities, today, grouped, isAdmin, currentUserId, availableData }: Props) {
  const rowProps = { today, isAdmin, currentUserId, availableData };

  if (!grouped) {
    return (
      <ul className="space-y-2">
        {activities.map((a) => <ActivityRow key={a.id} activity={a} showDate {...rowProps} />)}
      </ul>
    );
  }

  return (
    <div className="space-y-6">
      {groupByDay(activities, today).map((g) => (
        <section key={g.key} aria-labelledby={`day-${g.key}`}>
          <h2
            id={`day-${g.key}`}
            className="sticky top-[72px] z-10 -mx-2 mb-2 flex items-baseline gap-2 bg-(--brand-bg)/95 px-2 py-2 backdrop-blur-sm"
          >
            <span className={`text-[17px] font-semibold ${TONE[g.tone]}`}>{g.label}</span>
            <span className="text-[15px] text-gray-200">{g.items.length}</span>
          </h2>
          <ul className="space-y-2">
            {g.items.map((a) => <ActivityRow key={a.id} activity={a} showDate={false} {...rowProps} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}

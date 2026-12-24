import Link from "next/link";
import ActivityTypeIcon from "./ActivityTypeIcon";
import { TYPE_META, TYPE_ORDER } from "./activity-meta";
import { buildHref, type ActivitiesSearchParams } from "@/lib/activities-url";

/** Second row: activity-type chips. A selected chip is filled; clicking it again clears the type. */
export function ActivitiesTypeChips({ params }: { params: ActivitiesSearchParams }) {
  return (
    <nav aria-label="Tipo de atividade" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0 sm:pb-0">
      {TYPE_ORDER.map((type) => {
        const active = params.type === type;
        const meta = TYPE_META[type];
        return (
          <Link
            key={type}
            href={buildHref(params, { type: active ? null : type })}
            aria-pressed={active}
            className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-[15px] font-medium transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none ${
              active
                ? "border-purple-200 bg-purple-200 text-purple-950"
                : "border-white/25 text-gray-100 hover:border-white/45 hover:bg-[rgb(255_255_255/0.1)] hover:text-white"
            }`}
          >
            <span className={active ? "" : meta.text}>
              <ActivityTypeIcon type={type} className="h-[18px] w-[18px]" inheritColor />
            </span>
            {meta.label}
          </Link>
        );
      })}
    </nav>
  );
}

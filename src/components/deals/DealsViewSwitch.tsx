import Link from "next/link";
import { Columns3, List } from "lucide-react";
import { buildHref, getView, type DealsSearchParams } from "@/lib/deals-url";

/** Lista | Kanban — the only view toggle on the page. */
export function DealsViewSwitch({ params }: { params: DealsSearchParams }) {
  const view = getView(params);
  const items = [
    { key: "list", label: "Lista", Icon: List, href: buildHref(params, { view: null }) },
    { key: "kanban", label: "Kanban", Icon: Columns3, href: buildHref(params, { view: "kanban" }) },
  ] as const;
  return (
    <nav aria-label="Visualização" className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[rgb(0_0_0/0.28)] p-1">
      {items.map(({ key, label, Icon, href }) => {
        const active = view === key;
        return (
          <Link
            key={key}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-[15px] font-medium transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none ${
              active ? "bg-[rgb(255_255_255/0.16)] text-white ring-1 ring-inset ring-white/25" : "text-gray-100 hover:bg-[rgb(255_255_255/0.1)] hover:text-white"
            }`}
          >
            <Icon className="h-[18px] w-[18px]" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

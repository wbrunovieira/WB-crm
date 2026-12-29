import Link from "next/link";

export interface SegmentedNavItem {
  key: string;
  label: string;
  href: string;
  /** Tailwind background class of the status dot (e.g. "bg-sky-300"). */
  dot?: string;
  count?: number;
}

interface Props {
  items: SegmentedNavItem[];
  current: string;
  label: string;
  className?: string;
  /** Phones: tabs share the full width and drop the dots, so they fit without scrolling. */
  fillOnPhone?: boolean;
}

/** Page-level segmented navigation (status tabs): links, selected tab filled, aria-current. */
export function SegmentedNav({ items, current, label, className = "", fillOnPhone = false }: Props) {
  return (
    <nav
      aria-label={label}
      className={`inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl ${fillOnPhone ? "max-sm:flex max-sm:w-full" : ""} border border-white/15 bg-[rgb(0_0_0/0.28)] p-1 [scrollbar-width:none] ${className}`}
    >
      {items.map((item) => {
        const active = item.key === current;
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-lg px-4 ${fillOnPhone ? "max-sm:flex-1 max-sm:justify-center max-sm:px-2" : ""} text-[15px] font-medium transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none ${
              active
                ? "bg-primary text-white shadow-sm ring-1 ring-inset ring-white/25"
                : "text-gray-100 hover:bg-[rgb(255_255_255/0.12)] hover:text-white"
            }`}
          >
            {item.dot && <span className={`h-2 w-2 rounded-full ${item.dot} ${fillOnPhone ? "max-sm:hidden" : ""}`} aria-hidden />}
            {item.label}
            {item.count !== undefined && (
              <span className={`tabular-nums ${active ? "text-white/90" : "text-gray-300"}`}>{item.count}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

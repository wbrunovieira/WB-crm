"use client";

import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";

interface Props {
  /** Accessible name of the dialog (e.g. "Filtros de negócios"). */
  label: string;
  /** Number of applied filters hidden in this panel (shown as a badge). */
  activeCount: number;
  children: React.ReactNode;
}

/** A titled section inside the popover. */
export function FiltersGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-white/15 pt-4 first:border-t-0 first:pt-0">
      <h3 className="mb-3 text-[15px] font-semibold text-white">{title}</h3>
      {children}
    </section>
  );
}

/** "Filtros" button + popover (outside click and Esc close it; bottom sheet on phones). */
export function FiltersPopover({ label, activeCount, children }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex h-11 items-center gap-2 rounded-lg border px-4 text-[15px] font-medium transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none motion-reduce:active:scale-100 ${
          open ? "border-white/50 bg-[rgb(255_255_255/0.18)] text-white" : "border-white/25 text-gray-100 hover:border-white/45 hover:bg-[rgb(255_255_255/0.1)] hover:text-white"
        }`}
      >
        <SlidersHorizontal className="h-[18px] w-[18px]" aria-hidden />
        Filtros
        {activeCount > 0 && (
          <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-purple-200 px-1.5 text-sm font-semibold text-purple-950">
            {activeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={label}
          className="animate-menu-in absolute right-0 top-full z-30 mt-2 w-[min(24rem,calc(100vw-2rem))] origin-top-right max-h-[calc(100vh-11rem)] space-y-4 overflow-y-auto rounded-xl border border-white/20 p-4 shadow-2xl max-sm:fixed max-sm:inset-x-4 max-sm:top-24 max-sm:max-h-[75vh] max-sm:w-auto max-sm:overflow-y-auto"
          style={{ backgroundColor: "var(--brand-surface)" }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

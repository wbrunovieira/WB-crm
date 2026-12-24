"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

/** Collapsed-by-default details: plain description text, or custom children (e.g. a WhatsApp log). */
export function ActivityDescriptionExpand({
  description,
  label = "Ver descrição",
  children,
}: {
  description?: string;
  label?: string;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="mt-1.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-8 items-center gap-1 rounded-md pr-2 text-sm font-medium text-purple-100 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2)"
      >
        <ChevronDown className={`h-4 w-4 transition-transform duration-150 motion-reduce:transition-none ${open ? "rotate-180" : ""}`} aria-hidden />
        {open ? "Ocultar" : label}
      </button>
      {open && (children ?? (
        <p className="mt-1 max-w-3xl whitespace-pre-wrap text-[15px] leading-relaxed text-gray-100">{description}</p>
      ))}
    </div>
  );
}

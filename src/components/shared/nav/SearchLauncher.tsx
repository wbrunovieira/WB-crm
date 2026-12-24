"use client";

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { GlobalSearch } from "@/components/shared/GlobalSearch";

/**
 * Compact search for 1280–1599px, where the inline field would collide with the nav row.
 * An icon button opens the real GlobalSearch in a floating panel under the header.
 * Also opens with Ctrl/Cmd+K. Hidden at >=1600px (inline field) and below xl (drawer has its own).
 */
export function SearchLauncher() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && btnRef.current?.offsetParent) {
        e.preventDefault();
        setOpen(true);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    rootRef.current?.querySelector("input")?.focus();
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  return (
    <div ref={rootRef} className="relative hidden min-[1330px]:block min-[1600px]:hidden">
      <button
        ref={btnRef}
        type="button"
        aria-label="Buscar (Ctrl+K)"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-100 transition-[background-color,color,transform] duration-150 ease-out hover:bg-[rgb(255_255_255/0.15)] hover:text-white active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2)"
      >
        <Search className="h-[22px] w-[22px]" aria-hidden />
      </button>
      {open && (
        <div
          className="animate-menu-in absolute right-0 top-full z-50 mt-2 w-[26rem] origin-top-right rounded-xl border border-white/20 p-2 shadow-2xl"
          style={{ backgroundColor: "var(--brand-surface)" }}
        >
          <GlobalSearch />
        </div>
      )}
    </div>
  );
}

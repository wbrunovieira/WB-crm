"use client";

import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { buildHref } from "@/lib/deals-url";

const isTyping = (el: Element | null) =>
  !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || (el as HTMLElement).isContentEditable);

/** Search by title. "/" focuses it from anywhere on the page; Esc clears and leaves it. */
export function DealsSearch({ placeholder = "Buscar por título…" }: { placeholder?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const current = searchParams.get("search") ?? "";
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Keep the field in sync when the param changes from outside (chip removal, clear all).
  useEffect(() => {
    if (inputRef.current && document.activeElement !== inputRef.current && inputRef.current.value !== current) {
      inputRef.current.value = current;
    }
  }, [current]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(document.activeElement)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Text typed but not in the URL yet. Kept across a navigation so that clicking a tab right
  // after typing applies both, instead of the late search undoing the tab.
  const pendingRef = useRef<string | null>(null);
  const paramsRef = useRef(searchParams);

  const push = (value: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    pendingRef.current = null;
    router.replace(buildHref(new URLSearchParams(paramsRef.current.toString()), { search: value.trim() || null }), { scroll: false });
  };
  const schedule = (value: string, delay: number) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    pendingRef.current = value;
    debounceRef.current = setTimeout(() => push(value), delay);
  };

  const paramsKey = searchParams.toString();
  useEffect(() => {
    paramsRef.current = searchParams;
    if (pendingRef.current !== null) push(pendingRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a URL change flushes the pending text
  }, [paramsKey]);

  useEffect(() => {
    // A link was clicked while text is pending: let that navigation land first (the effect
    // above then applies the text); the long delay is only a fallback.
    const onClick = (e: MouseEvent) => {
      if (pendingRef.current !== null && (e.target as Element | null)?.closest?.("a[href]")) schedule(pendingRef.current, 2000);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs only
  }, []);

  return (
    <div className="relative flex w-full items-center sm:w-72">
      <Search className="pointer-events-none absolute left-3 h-[18px] w-[18px] text-purple-200" aria-hidden />
      <input
        ref={inputRef}
        type="text"
        defaultValue={current}
        onChange={(e) => {
          schedule(e.target.value, 350);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            if (debounceRef.current) clearTimeout(debounceRef.current);
            pendingRef.current = null;
            e.currentTarget.value = "";
            if (current) push("");
            e.currentTarget.blur();
          }
        }}
        placeholder={placeholder}
        aria-label="Buscar negócios por título"
        aria-keyshortcuts="/"
        className="field-ctl h-11 w-full rounded-lg border pl-10 pr-10 text-[15px] text-white"
      />
      {current ? (
        <button
          type="button"
          onClick={() => {
            if (inputRef.current) inputRef.current.value = "";
            push("");
          }}
          className="absolute right-1 flex h-9 w-9 items-center justify-center rounded-md text-purple-100 transition-colors hover:bg-[rgb(255_255_255/0.12)] hover:text-white focus-visible:outline-2 focus-visible:outline-(--brand-accent-2)"
          aria-label="Limpar busca"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      ) : (
        <kbd className="pointer-events-none absolute right-3 hidden h-6 min-w-6 items-center justify-center rounded border border-white/25 px-1.5 text-[13px] text-gray-200 sm:flex" aria-hidden>
          /
        </kbd>
      )}
    </div>
  );
}

"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { Search, X } from "lucide-react";
import { buildHref } from "@/lib/activities-url";

export function ActivitiesLeadSearch() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const current = searchParams.get("leadSearch") ?? "";
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Keep the field in sync when the param changes from outside (chip removal, clear all).
  useEffect(() => {
    if (inputRef.current && inputRef.current.value !== current) inputRef.current.value = current;
  }, [current]);

  const push = (value: string) => router.push(buildHref(searchParams, { leadSearch: value.trim() || null }));

  return (
    <div className="relative flex w-full items-center sm:w-64">
      <Search className="pointer-events-none absolute left-3 h-[18px] w-[18px] text-purple-200" aria-hidden />
      <input
        ref={inputRef}
        type="text"
        defaultValue={current}
        onChange={(e) => {
          if (debounceRef.current) clearTimeout(debounceRef.current);
          const v = e.target.value;
          debounceRef.current = setTimeout(() => push(v), 400);
        }}
        placeholder="Buscar por lead…"
        aria-label="Buscar atividades por lead"
        className="field-ctl h-11 w-full rounded-lg border pl-10 pr-10 text-[15px] text-white"
      />
      {current && (
        <button
          type="button"
          onClick={() => push("")}
          className="absolute right-1 flex h-9 w-9 items-center justify-center rounded-md text-purple-100 transition-colors hover:bg-[rgb(255_255_255/0.12)] hover:text-white focus-visible:outline-2 focus-visible:outline-(--brand-accent-2)"
          aria-label="Limpar busca"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

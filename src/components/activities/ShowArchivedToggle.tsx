"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { buildHref } from "@/lib/activities-url";

/** Switch: include activities of archived leads. */
export function ShowArchivedToggle() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isActive = searchParams.get("showArchived") === "true";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isActive}
      onClick={() => router.replace(buildHref(searchParams, { showArchived: isActive ? null : "true" }))}
      className="flex w-full items-center justify-between gap-3 rounded-lg px-1 py-1 text-left text-[15px] text-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-accent-2)"
    >
      <span>
        <span className="block font-medium text-white">Incluir leads arquivados</span>
        <span className="block text-sm text-gray-300">Mostra atividades de leads que você arquivou</span>
      </span>
      <span
        aria-hidden
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-150 motion-reduce:transition-none ${isActive ? "bg-primary" : "bg-[rgb(255_255_255/0.25)]"}`}
      >
        <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-[#ffffff] shadow transition-transform duration-150 motion-reduce:transition-none ${isActive ? "translate-x-5" : ""}`} />
      </span>
    </button>
  );
}

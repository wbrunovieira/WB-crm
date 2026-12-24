"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { buildHref } from "@/lib/activities-url";

export function ActivitiesSortSelect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentSort = searchParams.get("sortBy") || "default";

  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-gray-100">Ordenar por</span>
      <select
        value={currentSort}
        onChange={(e) => router.push(buildHref(searchParams, { sortBy: e.target.value === "default" ? null : e.target.value }))}
        className="field-ctl h-11 w-full rounded-lg border px-3 text-[15px] text-white"
      >
        <option value="default">Padrão</option>
        <option value="dueDate-asc">Data (Mais antiga)</option>
        <option value="dueDate-desc">Data (Mais recente)</option>
        <option value="created-desc">Criação (Mais recente)</option>
        <option value="created-asc">Criação (Mais antiga)</option>
        <option value="subject">Assunto (A-Z)</option>
      </select>
    </label>
  );
}

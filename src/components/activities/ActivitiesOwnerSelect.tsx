"use client";

import { useRouter, useSearchParams } from "next/navigation";
import type { UserListItem } from "@/hooks/users/use-users";
import { buildHref } from "@/lib/activities-url";

/** Admin-only: whose activities to show (all / mine / a specific user). */
export function ActivitiesOwnerSelect({ users, currentUserId }: { users: UserListItem[]; currentUserId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-gray-100">Responsável</span>
      <select
        value={searchParams.get("owner") || "all"}
        onChange={(e) => router.push(buildHref(searchParams, { owner: e.target.value === "all" ? null : e.target.value }))}
        className="field-ctl h-11 w-full rounded-lg border px-3 text-[15px] text-white"
      >
        <option value="all">Todos</option>
        <option value="mine">Apenas meus</option>
        {users.filter((u) => u.id !== currentUserId).map((u) => (
          <option key={u.id} value={u.id}>Apenas {u.name}</option>
        ))}
      </select>
    </label>
  );
}

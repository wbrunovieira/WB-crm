"use client";

import { useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { apiFetch } from "@/lib/api-client";
import { ScheduleNextActivityModal } from "@/components/activities/ScheduleNextActivityModal";

type AvailableData = {
  deals: { id: string; title: string }[];
  contacts: { id: string; name: string }[];
  leads: { id: string; businessName: string }[];
  partners: { id: string; name: string }[];
};

export interface SchedulableDeal {
  id: string;
  title: string;
  contact: { id: string; name: string } | null;
}

/**
 * One schedule modal per page (not per row): `open(deal)` lazily loads the pickers'
 * data once and shows the modal. Render `modal` once, outside any grouping branch.
 */
export function useScheduleActivity() {
  const { data: session } = useSession();
  const token = session?.user?.accessToken ?? "";
  const [deal, setDeal] = useState<SchedulableDeal | null>(null);
  const [data, setData] = useState<AvailableData | null>(null);

  const open = async (target: SchedulableDeal) => {
    if (!data) {
      const [deals, contacts, leads, partners] = await Promise.all([
        apiFetch<{ id: string; title: string }[]>("/deals", token).catch(() => []),
        apiFetch<{ id: string; name: string }[]>("/contacts", token).catch(() => []),
        apiFetch<{ leads: { id: string; businessName: string }[] }>("/leads?pageSize=200", token).catch(() => ({ leads: [] })),
        apiFetch<{ id: string; name: string }[]>("/partners", token).catch(() => []),
      ]);
      setData({
        deals: deals.map((d) => ({ id: d.id, title: d.title })),
        contacts: contacts.map((c) => ({ id: c.id, name: c.name })),
        leads: (leads.leads ?? []).map((l) => ({ id: l.id, businessName: l.businessName })),
        partners: partners.map((p) => ({ id: p.id, name: p.name })),
      });
    }
    setDeal(target);
  };

  // Stable identity: the modal resets its form whenever this object changes.
  const previousActivity = useMemo(
    () => deal && {
      dealId: deal.id,
      dealTitle: deal.title,
      subject: deal.title,
      contactId: deal.contact?.id ?? null,
      contactName: deal.contact?.name,
    },
    [deal],
  );

  const modal =
    previousActivity && data ? (
      <ScheduleNextActivityModal
        isOpen
        onClose={() => setDeal(null)}
        previousActivity={previousActivity}
        availableData={data}
      />
    ) : null;

  return { open, modal };
}


import { backendFetch } from "@/lib/backend/client";

export async function getDealsList() {
  try {
    const deals = await backendFetch<{ id: string; title: string; leadId?: string | null; organizationId?: string | null; contactId?: string | null }[]>("/deals");
    return deals.map((d) => ({ id: d.id, title: d.title, leadId: d.leadId ?? null, organizationId: d.organizationId ?? null, contactId: d.contactId ?? null }));
  } catch {
    return [];
  }
}

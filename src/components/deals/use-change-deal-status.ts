"use client";

import { useRouter } from "next/navigation";
import confetti from "canvas-confetti";
import { toast } from "sonner";
import { useUpdateDeal } from "@/hooks/deals/use-deals";

export type DealStatus = "open" | "won" | "lost";

/** Fields the PATCH has always carried along with the status (kept identical to the old select). */
export interface DealStatusPayload {
  title: string;
  value: number;
  currency: string;
  stageId: string;
  contactId: string | null;
  organizationId: string | null;
  expectedCloseDate: string | Date | null;
}

export function fireConfetti() {
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
  setTimeout(() => confetti({ particleCount: 50, angle: 60, spread: 55, origin: { x: 0 } }), 150);
  setTimeout(() => confetti({ particleCount: 50, angle: 120, spread: 55, origin: { x: 1 } }), 300);
}

/** Changes a deal's status, refreshes the server data and celebrates a win. */
export function useChangeDealStatus() {
  const router = useRouter();
  const mutation = useUpdateDeal();

  const changeStatus = async (dealId: string, status: DealStatus, data: DealStatusPayload): Promise<boolean> => {
    try {
      await mutation.mutateAsync({
        id: dealId,
        ...data,
        status,
        contactId: data.contactId ?? undefined,
        organizationId: data.organizationId ?? undefined,
        expectedCloseDate: data.expectedCloseDate
          ? new Date(data.expectedCloseDate).toISOString().split("T")[0]
          : undefined,
      });
      router.refresh();
      if (status === "won") fireConfetti();
      return true;
    } catch (error) {
      console.error("Erro ao atualizar status:", error);
      toast.error("Erro ao atualizar status");
      return false;
    }
  };

  return { changeStatus, isPending: mutation.isPending };
}

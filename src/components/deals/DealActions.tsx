"use client";

import { createContext, useContext } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useDeleteDeal, useUpdateDealStage } from "@/hooks/deals/use-deals";
import { ConfirmDialog, useConfirmDialog } from "@/components/shared/ConfirmDialog";
import type { DealListItem } from "@/types/deal";
import { useChangeDealStatus, type DealStatus } from "./use-change-deal-status";
import { useScheduleActivity } from "./use-schedule-activity";

interface DealActions {
  schedule: (deal: DealListItem) => void;
  setStatus: (deal: DealListItem, status: DealStatus) => Promise<void>;
  /** `confirmLost` asks first (menu clicks); a drag is deliberate enough to skip it. */
  moveToStage: (deal: DealListItem, stageId: string, opts?: { confirmLost?: boolean }) => Promise<boolean>;
  remove: (deal: DealListItem) => Promise<void>;
}

const Ctx = createContext<DealActions | null>(null);

/**
 * Page-level owner of every row action, so the schedule modal and the confirm dialog
 * exist once (grouped, ungrouped, cards and kanban all share them) and never unmount
 * with a closing menu.
 */
export function DealActionsProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { open, modal } = useScheduleActivity();
  const { changeStatus } = useChangeDealStatus();
  const deleteMutation = useDeleteDeal();
  const stageMutation = useUpdateDealStage();
  const { confirm, dialogProps } = useConfirmDialog();

  const confirmLost = (deal: DealListItem) =>
    confirm({
      title: "Marcar como perdido",
      message: `Marcar "${deal.title}" como perdido?`,
      confirmLabel: "Marcar como perdido",
      variant: "danger",
    });

  const actions: DealActions = {
    schedule: (deal) => void open(deal),
    setStatus: async (deal, status) => {
      if (status === "lost" && !(await confirmLost(deal))) return;
      const done = await changeStatus(deal.id, status, {
        title: deal.title,
        value: deal.value,
        currency: deal.currency,
        stageId: deal.stage.id,
        contactId: deal.contact?.id ?? null,
        organizationId: deal.organization?.id ?? null,
        expectedCloseDate: deal.expectedCloseDate,
      });
      if (done) toast.success(status === "won" ? "Negócio ganho!" : status === "lost" ? "Negócio marcado como perdido" : "Negócio reaberto");
    },
    moveToStage: async (deal, stageId, opts) => {
      if (opts?.confirmLost && !(await confirmLost(deal))) return false;
      // No "same stage" shortcut: `deal` may be stale while a previous move is still refreshing.
      try {
        await stageMutation.mutateAsync({ id: deal.id, stageId });
        router.refresh();
        return true;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao mover negócio");
        return false;
      }
    },
    remove: async (deal) => {
      const ok = await confirm({
        title: "Excluir negócio",
        message: `Excluir "${deal.title}"? Essa ação não pode ser desfeita.`,
        confirmLabel: "Excluir",
        variant: "danger",
      });
      if (!ok) return;
      try {
        await deleteMutation.mutateAsync(deal.id);
        toast.success("Negócio excluído com sucesso!");
        router.refresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao excluir negócio");
      }
    },
  };

  return (
    <Ctx.Provider value={actions}>
      {children}
      {modal}
      <ConfirmDialog {...dialogProps} />
    </Ctx.Provider>
  );
}

export function useDealActions(): DealActions {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useDealActions must be used inside <DealActionsProvider>");
  return ctx;
}

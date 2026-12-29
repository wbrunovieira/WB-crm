"use client";

import { useMemo } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { useUpdateDealStage } from "@/hooks/deals/use-deals";
import { usePipelines } from "@/hooks/pipelines/use-pipelines";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmDialog, useConfirmDialog } from "@/components/shared/ConfirmDialog";
import { terminalStageIds, type StageInfo } from "@/lib/deals-summary";

type DealStageSelectProps = {
  dealId: string;
  currentStageId: string;
  /** Stages already loaded by the page (avoids a loading flash per row). */
  stages?: StageInfo[];
  /** Shown while stages load and as the accessible name. */
  currentStageName?: string;
  dealTitle?: string;
};

/** Stage picker as a neutral pill: working stages in pipeline order, Ganho/Perdido under a separator. */
export function DealStageSelect({ dealId, currentStageId, stages: given, currentStageName, dealTitle }: DealStageSelectProps) {
  const router = useRouter();
  const updateStageMutation = useUpdateDealStage();
  const { confirm, dialogProps } = useConfirmDialog();
  const { data: pipelines = [], isLoading } = usePipelines();

  const all = useMemo<StageInfo[]>(
    () => given ?? pipelines.flatMap((p) => p.stages.map((s) => ({ id: s.id, name: s.name, order: s.order, probability: s.probability, pipelineId: p.id, pipelineName: p.name }))),
    [given, pipelines],
  );
  // The deal's own pipeline first; other pipelines follow as groups, so it can still be moved across.
  const pipelineId = all.find((s) => s.id === currentStageId)?.pipelineId;
  const stages = all.filter((s) => !pipelineId || s.pipelineId === pipelineId).sort((a, b) => a.order - b.order);
  const terminal = terminalStageIds(stages);
  const working = stages.filter((s) => !terminal.has(s.id));
  const closing = stages.filter((s) => terminal.has(s.id));
  const others = new Map<string, StageInfo[]>();
  if (pipelineId) for (const s of all) if (s.pipelineId !== pipelineId) others.set(s.pipelineId, [...(others.get(s.pipelineId) ?? []), s]);

  const handleStageChange = async (newStageId: string) => {
    if (newStageId === currentStageId) return;
    // The backend marks the deal as lost on a 0 % stage; a slip in the list must not do that silently.
    if (all.find((s) => s.id === newStageId)?.probability === 0) {
      const ok = await confirm({
        title: "Marcar como perdido",
        message: dealTitle ? `Marcar "${dealTitle}" como perdido?` : "Marcar este negócio como perdido?",
        confirmLabel: "Marcar como perdido",
        variant: "danger",
      });
      if (!ok) return;
    }
    try {
      await updateStageMutation.mutateAsync({ id: dealId, stageId: newStageId });
      router.refresh();
    } catch {
      toast.error("Erro ao atualizar estágio");
    }
  };

  if ((!given && isLoading) || stages.length === 0) {
    return (
      <span className="inline-flex h-8 max-w-full items-center rounded-full bg-[rgb(255_255_255/0.08)] px-3 text-sm text-gray-200">
        {currentStageName ?? "…"}
      </span>
    );
  }

  return (
    <div className="relative inline-flex max-w-full">
      <select
        value={currentStageId}
        onChange={(e) => handleStageChange(e.target.value)}
        disabled={updateStageMutation.isPending}
        aria-label={dealTitle ? `Estágio de ${dealTitle}` : "Estágio"}
        className="stage-pill h-8 max-w-full cursor-pointer appearance-none truncate rounded-full border pl-3 pr-8 text-sm font-medium text-gray-50 disabled:cursor-wait disabled:opacity-60"
      >
        {working.map((stage) => (
          <option key={stage.id} value={stage.id}>{stage.name}</option>
        ))}
        {closing.length > 0 && (
          <optgroup label="Encerramento">
            {closing.map((stage) => (
              <option key={stage.id} value={stage.id}>{stage.name}</option>
            ))}
          </optgroup>
        )}
        {Array.from(others.entries()).map(([id, list]) => (
          <optgroup key={id} label={`Pipeline ${list[0].pipelineName ?? ""}`.trim()}>
            {[...list].sort((a, b) => a.order - b.order).map((stage) => (
              <option key={stage.id} value={stage.id}>{stage.name}</option>
            ))}
          </optgroup>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-200" aria-hidden />
      {dialogProps.isOpen && createPortal(<ConfirmDialog {...dialogProps} />, document.body)}
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useDeleteActivity } from "@/hooks/activities/use-activities";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";

export default function DeleteActivityButton({
  activityId,
  variant = "icon",
  onDone,
}: {
  activityId: string;
  /** "menu" renders a full-width menu item (used by the activities row menu). */
  variant?: "icon" | "menu";
  onDone?: () => void;
}) {
  const router = useRouter();
  const deleteActivity = useDeleteActivity();
  const isDeleting = deleteActivity.isPending;

  async function handleDelete() {
    toast.promise(
      () => deleteActivity.mutateAsync(activityId),
      {
        loading: "Excluindo atividade...",
        success: () => { router.refresh(); return "Atividade excluída com sucesso!"; },
        error: (error) => error instanceof Error ? error.message : "Erro ao excluir atividade",
      },
    );
  }

  function confirmDelete() {
    onDone?.();
    toast("Tem certeza que deseja excluir esta atividade?", {
      description: "Esta ação não pode ser desfeita.",
      action: {
        label: "Excluir",
        onClick: handleDelete,
      },
      cancel: {
        label: "Cancelar",
        onClick: () => {},
      },
    });
  }

  if (variant === "menu") {
    return (
      <button
        type="button"
        role="menuitem"
        onClick={confirmDelete}
        disabled={isDeleting}
        className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] font-medium text-rose-200 transition-colors hover:bg-[rgb(251_113_133/0.16)] focus:bg-[rgb(251_113_133/0.16)] focus:outline-none disabled:opacity-50"
      >
        <Trash2 className="h-[18px] w-[18px]" aria-hidden />
        Excluir atividade
      </button>
    );
  }

  return (
    <button
      onClick={confirmDelete}
      disabled={isDeleting}
      className="text-gray-600 hover:text-red-600 disabled:opacity-50"
      title="Excluir atividade"
    >
      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
      </svg>
    </button>
  );
}

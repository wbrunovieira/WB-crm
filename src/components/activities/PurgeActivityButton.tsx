"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api-client";

export default function PurgeActivityButton({ activityId, onPurged, variant = "icon" }: { activityId: string; onPurged?: () => void; variant?: "icon" | "menu" }) {
  const { data: session } = useSession();
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const token = session?.user?.accessToken ?? "";

  if (session?.user?.role !== "admin") return null;

  async function handlePurge() {
    setLoading(true);
    try {
      await apiFetch(`/activities/${activityId}/purge`, token, { method: "DELETE" });
      toast.success("Atividade excluída permanentemente.");
      onPurged?.();
    } catch {
      toast.error("Erro ao excluir atividade");
    } finally {
      setLoading(false);
      setConfirming(false);
    }
  }

  if (variant === "menu") {
    return confirming ? (
      <div className="rounded-lg border border-rose-300/40 bg-[rgb(251_113_133/0.12)] p-3">
        <p className="text-sm text-rose-100">Apaga tudo (GoTo, transcrição, gravação). Não dá para desfazer.</p>
        <div className="mt-2 flex gap-2">
          <button type="button" role="menuitem" onClick={handlePurge} disabled={loading} className="h-10 rounded-lg bg-rose-600 px-3 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50">
            {loading ? "Excluindo…" : "Excluir de vez"}
          </button>
          <button type="button" role="menuitem" onClick={() => setConfirming(false)} className="h-10 rounded-lg px-3 text-sm font-medium text-gray-100 hover:bg-[rgb(255_255_255/0.12)]">
            Cancelar
          </button>
        </div>
      </div>
    ) : (
      <button
        type="button"
        role="menuitem"
        onClick={() => setConfirming(true)}
        className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] font-medium text-rose-200 transition-colors hover:bg-[rgb(251_113_133/0.16)] focus:bg-[rgb(251_113_133/0.16)] focus:outline-none"
      >
        <Trash2 size={18} aria-hidden />
        Excluir permanentemente…
      </button>
    );
  }

  if (confirming) {
    return (
      <span className="flex items-center gap-1 text-xs">
        <button
          onClick={handlePurge}
          disabled={loading}
          className="text-red-600 hover:text-red-800 font-medium disabled:opacity-50"
        >
          {loading ? "..." : "Confirmar"}
        </button>
        <button onClick={() => setConfirming(false)} className="text-gray-500 hover:text-gray-700">
          Cancelar
        </button>
      </span>
    );
  }

  return (
    <button
      onClick={() => setConfirming(true)}
      className="text-red-400 hover:text-red-600"
      title="Excluir permanentemente — apaga todos os dados (GoTo, transcrição, gravação)"
    >
      <Trash2 size={15} />
    </button>
  );
}

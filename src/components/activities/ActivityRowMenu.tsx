"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MoreVertical, Pencil, SkipForward, XCircle } from "lucide-react";
import { useMenuKeys } from "@/components/shared/nav/use-menu-keys";
import { ActivityOutcomeDialog, type OutcomeMode } from "./ActivityOutcomeButtons";
import DeleteActivityButton from "./DeleteActivityButton";
import PurgeActivityButton from "./PurgeActivityButton";

interface Props {
  activityId: string;
  /** Pending activities can still be marked as failed or skipped. */
  pending: boolean;
  isAdmin: boolean;
  subject: string;
}

const ITEM =
  "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] font-medium text-white transition-colors hover:bg-[rgb(255_255_255/0.14)] focus:bg-[rgb(255_255_255/0.14)] focus:outline-none";

/** Row actions: edit (revealed on hover/focus) + a kebab with the secondary and destructive actions. */
export function ActivityRowMenu({ activityId, pending, isAdmin, subject }: Props) {
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<OutcomeMode | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const { onPanelKeyDown, onTriggerKeyDown } = useMenuKeys(open, () => setOpen(false), triggerRef, panelRef);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const openDialog = (mode: OutcomeMode) => {
    setOpen(false);
    setDialog(mode);
  };

  return (
    <div ref={rootRef} className="relative flex shrink-0 items-center gap-1">
      <Link
        href={`/activities/${activityId}/edit`}
        aria-label={`Editar atividade: ${subject}`}
        title="Editar"
        className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-100 opacity-0 transition-[opacity,background-color] duration-150 hover:bg-[rgb(255_255_255/0.14)] hover:text-white focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-(--brand-accent-2) group-focus-within:opacity-100 group-hover:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100"
      >
        <Pencil className="h-[18px] w-[18px]" aria-hidden />
      </Link>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Mais ações: ${subject}`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => onTriggerKeyDown(e, () => setOpen(true))}
        className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-100 transition-[background-color,transform] duration-150 hover:bg-[rgb(255_255_255/0.14)] hover:text-white active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        <MoreVertical className="h-5 w-5" aria-hidden />
      </button>

      {open && (
        <div
          ref={panelRef}
          role="menu"
          aria-label="Ações da atividade"
          onKeyDown={onPanelKeyDown}
          className="animate-menu-in absolute right-0 top-full z-20 mt-1 w-72 origin-top-right rounded-xl border border-white/20 p-1.5 shadow-2xl"
          style={{ backgroundColor: "var(--brand-surface)" }}
        >
          <Link role="menuitem" href={`/activities/${activityId}/edit`} className={ITEM}>
            <Pencil className="h-[18px] w-[18px]" aria-hidden />
            Editar
          </Link>
          {pending && (
            <>
              <button type="button" role="menuitem" onClick={() => openDialog("failed")} className={ITEM}>
                <XCircle className="h-[18px] w-[18px]" aria-hidden />
                Marcar como falha
              </button>
              <button type="button" role="menuitem" onClick={() => openDialog("skipped")} className={ITEM}>
                <SkipForward className="h-[18px] w-[18px]" aria-hidden />
                Pular atividade
              </button>
            </>
          )}
          <div role="separator" className="my-1.5 border-t border-white/15" />
          <DeleteActivityButton activityId={activityId} variant="menu" onDone={() => setOpen(false)} />
          {isAdmin && <PurgeActivityButton activityId={activityId} variant="menu" />}
        </div>
      )}

      {dialog && <ActivityOutcomeDialog activityId={activityId} mode={dialog} onClose={() => setDialog(null)} />}
    </div>
  );
}

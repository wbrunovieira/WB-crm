"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, CalendarPlus, ExternalLink, MoreVertical, Pencil, RotateCcw, Trash2, Trophy, XCircle } from "lucide-react";
import { useMenuKeys } from "@/components/shared/nav/use-menu-keys";
import type { DealListItem } from "@/types/deal";
import type { StageInfo } from "@/lib/deals-summary";
import { useDealActions } from "./DealActions";

interface Props {
  deal: DealListItem;
  /** When given, the menu offers "Mover para…" (the non-drag alternative in kanban). */
  moveStages?: StageInfo[];
  className?: string;
}

const ITEM =
  "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] font-medium text-white transition-colors hover:bg-[rgb(255_255_255/0.14)] focus:bg-[rgb(255_255_255/0.14)] focus:outline-none";

/** Fixed position next to the trigger, opening upward when there is more room above. */
function placeMenu(trigger: HTMLElement): CSSProperties {
  const GAP = 4, MARGIN = 8, WIDTH = 288, COMFORTABLE = 420;
  const r = trigger.getBoundingClientRect();
  const below = window.innerHeight - r.bottom - GAP - MARGIN;
  const above = r.top - GAP - MARGIN;
  const up = below < COMFORTABLE && above > below;
  return {
    left: Math.max(MARGIN, Math.min(r.right - WIDTH, window.innerWidth - WIDTH - MARGIN)),
    maxHeight: up ? above : below,
    transformOrigin: up ? "bottom right" : "top right",
    ...(up ? { bottom: window.innerHeight - r.top + GAP } : { top: r.bottom + GAP }),
  };
}

/** Kebab with every row action: open, edit, schedule, win/lose/reopen, move, delete. */
export function DealRowMenu({ deal, moveStages, className = "" }: Props) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CSSProperties>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  const { onPanelKeyDown, onTriggerKeyDown } = useMenuKeys(open, close, triggerRef, panelRef);
  const actions = useDealActions();
  const isOpenDeal = deal.status === "open";

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!rootRef.current?.contains(t) && !panelRef.current?.contains(t)) setOpen(false);
    };
    // The panel is fixed, so it would detach from its row when anything behind it scrolls.
    const onScroll = (e: Event) => {
      if (!panelRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  const openMenu = () => {
    if (triggerRef.current) setPlace(placeMenu(triggerRef.current));
    setOpen(true);
  };

  const run = (fn: () => void) => () => {
    close();
    triggerRef.current?.focus({ preventScroll: true }); // dialogs return focus here when they close
    fn();
  };

  return (
    <div ref={rootRef} className={`relative ${className}`} onPointerDown={(e) => e.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Ações do negócio: ${deal.title}`}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={(e) => {
          e.stopPropagation();
          onTriggerKeyDown(e, openMenu);
        }}
        className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-100 transition-[background-color,transform] duration-150 hover:bg-[rgb(255_255_255/0.14)] hover:text-white active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-(--brand-accent-2) motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        <MoreVertical className="h-5 w-5" aria-hidden />
      </button>

      {/* Portalled: scroll containers (kanban board, table) would clip it. */}
      {open && createPortal(
        <div
          ref={panelRef}
          role="menu"
          aria-label="Ações do negócio"
          onKeyDown={(e) => {
            e.stopPropagation();
            onPanelKeyDown(e);
          }}
          className="animate-menu-in fixed z-50 w-72 overflow-y-auto rounded-xl border border-white/20 p-1.5 text-left shadow-2xl"
          style={{ ...place, backgroundColor: "var(--brand-surface)" }}
        >
          <Link role="menuitem" href={`/deals/${deal.id}`} className={ITEM}>
            <ExternalLink className="h-[18px] w-[18px]" aria-hidden />
            Abrir
          </Link>
          <Link role="menuitem" href={`/deals/${deal.id}/edit`} className={ITEM}>
            <Pencil className="h-[18px] w-[18px]" aria-hidden />
            Editar
          </Link>
          <button type="button" role="menuitem" onClick={run(() => actions.schedule(deal))} className={ITEM}>
            <CalendarPlus className="h-[18px] w-[18px]" aria-hidden />
            Agendar atividade
          </button>

          {moveStages && moveStages.length > 1 && (
            <>
              <div role="separator" className="my-1.5 border-t border-white/15" />
              <p className="px-3 pb-1 pt-1.5 text-sm font-medium text-gray-200" aria-hidden>Mover para</p>
              {moveStages.filter((s) => s.id !== deal.stage.id).map((s) => (
                <button key={s.id} type="button" role="menuitem" onClick={run(() => void actions.moveToStage(deal, s.id, { confirmLost: s.probability === 0 }))} className={ITEM}>
                  <ArrowRight className="h-[18px] w-[18px] text-gray-200" aria-hidden />
                  <span className="sr-only">Mover para </span>
                  {s.name}
                </button>
              ))}
            </>
          )}

          <div role="separator" className="my-1.5 border-t border-white/15" />
          {isOpenDeal ? (
            <>
              <button type="button" role="menuitem" onClick={run(() => void actions.setStatus(deal, "won"))} className={ITEM}>
                <Trophy className="h-[18px] w-[18px] text-emerald-300" aria-hidden />
                Marcar como ganho
              </button>
              <button type="button" role="menuitem" onClick={run(() => void actions.setStatus(deal, "lost"))} className={ITEM}>
                <XCircle className="h-[18px] w-[18px] text-rose-300" aria-hidden />
                Marcar como perdido
              </button>
            </>
          ) : (
            <button type="button" role="menuitem" onClick={run(() => void actions.setStatus(deal, "open"))} className={ITEM}>
              <RotateCcw className="h-[18px] w-[18px] text-sky-300" aria-hidden />
              Reabrir negócio
            </button>
          )}
          <div role="separator" className="my-1.5 border-t border-white/15" />
          <button
            type="button"
            role="menuitem"
            onClick={run(() => void actions.remove(deal))}
            className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] font-medium text-rose-200 transition-colors hover:bg-[rgb(251_113_133/0.16)] focus:bg-[rgb(251_113_133/0.16)] focus:outline-none"
          >
            <Trash2 className="h-[18px] w-[18px]" aria-hidden />
            Excluir negócio
          </button>
        </div>,
        document.body,
      )}
    </div>
  );
}

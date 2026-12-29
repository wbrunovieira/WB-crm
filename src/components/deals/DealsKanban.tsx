"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { Trophy, XCircle } from "lucide-react";
import type { DealListItem } from "@/types/deal";
import { calculateTotalInCurrency } from "@/lib/utils";
import { dealSignals, terminalStageIds, type StageInfo } from "@/lib/deals-summary";
import { useDealActions } from "./DealActions";
import { DealRowMenu } from "./DealRowMenu";
import { useDisplayCurrency } from "./DealsCurrency";
import { ACCENT, Counterparty, FOCUS_RING, NextActivity, ReferralPill, money } from "./deal-parts";

interface Props {
  deals: DealListItem[];
  /** Stages of the selected pipeline, any order. */
  stages: StageInfo[];
  pipelineName: string;
  today: string;
}

/** Below 640 px drag is off; "Mover para…" in the card menu changes the stage. */
function useCanDrag() {
  const [can, setCan] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 640px)");
    const update = () => setCan(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return can;
}

/** Arrow left/right jumps to the neighbouring column (dnd-kit's default moves 25 px). */
const columnCoordinates: KeyboardCoordinateGetter = (event, { context: { collisionRect, droppableRects } }) => {
  if (!collisionRect || (event.code !== "ArrowRight" && event.code !== "ArrowLeft")) return undefined;
  event.preventDefault();
  const rects = Array.from(droppableRects.values()).sort((a, b) => a.left - b.left || a.top - b.top);
  const cx = collisionRect.left + collisionRect.width / 2;
  const cy = collisionRect.top + collisionRect.height / 2;
  const idx = rects.findIndex((r) => cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom);
  const from = idx === -1 ? rects.findIndex((r) => cx >= r.left && cx <= r.right) : idx;
  const target = rects[from + (event.code === "ArrowRight" ? 1 : -1)];
  if (!target) return undefined;
  return {
    x: target.left + Math.max(0, (target.width - collisionRect.width) / 2),
    y: target.top + Math.min(64, Math.max(0, target.height - collisionRect.height) / 2),
  };
};

export function DealsKanban({ deals, stages, pipelineName, today }: Props) {
  const actions = useDealActions();
  const { currency } = useDisplayCurrency();
  const canDrag = useCanDrag();
  const [moved, setMoved] = useState<Record<string, string>>({});
  const [active, setActive] = useState<DealListItem | null>(null);
  const [mobileStage, setMobileStage] = useState<string | null>(null);

  // Fresh server data replaces the optimistic moves.
  useEffect(() => setMoved({}), [deals]);

  const ordered = useMemo(() => [...stages].sort((a, b) => a.order - b.order), [stages]);
  const terminal = useMemo(() => terminalStageIds(ordered), [ordered]);
  // A reopened deal keeps its Ganho/Perdido stage: show that stage as a regular column while
  // it holds open deals, otherwise they would vanish from the board.
  const occupied = new Set(deals.map((d) => d.stage.id));
  const isColumn = (s: StageInfo) => !terminal.has(s.id) || occupied.has(s.id);
  const working = ordered.filter(isColumn);
  const closing = ordered.filter((s) => !isColumn(s));
  const stageName = (id: string) => ordered.find((s) => s.id === id)?.name ?? "";

  const byStage = useMemo(() => {
    const map = new Map<string, DealListItem[]>();
    for (const d of deals) {
      const stageId = moved[d.id] ?? d.stage.id;
      // Just dropped on Ganho/Perdido: leaves the open board.
      if (stageId !== d.stage.id && terminal.has(stageId)) continue;
      map.set(stageId, [...(map.get(stageId) ?? []), d]);
    }
    return map;
  }, [deals, moved, terminal]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: columnCoordinates }),
  );

  const titleOf = (id: string | number) => deals.find((d) => d.id === id)?.title ?? "negócio";
  const announcements: Announcements = {
    onDragStart: ({ active: a }) => `Negócio ${titleOf(a.id)} levantado. Use as setas esquerda e direita para escolher o estágio, espaço para soltar, Esc para cancelar.`,
    onDragOver: ({ active: a, over }) => (over ? `${titleOf(a.id)} sobre o estágio ${stageName(String(over.id))}.` : `${titleOf(a.id)} fora de um estágio.`),
    onDragEnd: ({ active: a, over }) => (over ? `${titleOf(a.id)} movido para ${stageName(String(over.id))}.` : `${titleOf(a.id)} solto sem mudar de estágio.`),
    onDragCancel: ({ active: a }) => `Movimento cancelado. ${titleOf(a.id)} continua no mesmo estágio.`,
  };

  const onDragStart = (e: DragStartEvent) => setActive(deals.find((d) => d.id === e.active.id) ?? null);
  const onDragEnd = async (e: DragEndEvent) => {
    setActive(null);
    const deal = deals.find((d) => d.id === e.active.id);
    const target = e.over ? String(e.over.id) : null;
    const from = deal ? moved[deal.id] ?? deal.stage.id : null;
    if (!deal || !target || target === from) return;
    setMoved((m) => ({ ...m, [deal.id]: target }));
    const ok = await actions.moveToStage(deal, target);
    if (!ok) setMoved((m) => ({ ...m, [deal.id]: from! }));
  };

  const currentMobile = mobileStage ?? working[0]?.id;

  return (
    <DndContext
      id="deals-kanban"
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActive(null)}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable: "Para mover um negócio, pressione espaço ou Enter. Use as setas esquerda e direita para escolher o estágio e espaço para soltar. Esc cancela.",
        },
      }}
    >
      <p className="sr-only">Pipeline {pipelineName}</p>

      {/* Phone: one column at a time */}
      <nav aria-label="Estágios" className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:hidden">
        {working.map((s) => {
          const selected = s.id === currentMobile;
          const count = byStage.get(s.id)?.length ?? 0;
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setMobileStage(s.id)}
              className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-medium transition-colors ${FOCUS_RING} ${
                selected ? "bg-primary text-white ring-1 ring-inset ring-white/25" : "bg-[rgb(255_255_255/0.08)] text-gray-100"
              }`}
            >
              {s.name}
              <span className="tabular-nums opacity-90">{count}</span>
            </button>
          );
        })}
      </nav>

      <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex items-start gap-3">
          {working.map((s) => {
            const list = byStage.get(s.id) ?? [];
            return (
              <KanbanColumn
                key={s.id}
                stage={s}
                deals={list}
                total={calculateTotalInCurrency(list, currency)}
                currency={currency}
                today={today}
                dragging={!!active}
                canDrag={canDrag}
                moveStages={ordered}
                hiddenOnPhone={s.id !== currentMobile}
              />
            );
          })}
          {closing.length > 0 && (
            <div className="hidden w-44 shrink-0 flex-col gap-3 sm:flex">
              {closing.map((s) => <TerminalColumn key={s.id} stage={s} dragging={!!active} />)}
            </div>
          )}
        </div>
      </div>

      <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }}>
        {active ? (
          <div className="w-[264px] rotate-[1.5deg] cursor-grabbing shadow-2xl motion-reduce:rotate-0">
            <CardBody deal={active} today={today} overlay />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function KanbanColumn({ stage, deals, total, currency, today, dragging, canDrag, moveStages, hiddenOnPhone }: {
  stage: StageInfo;
  deals: DealListItem[];
  total: number;
  currency: string;
  today: string;
  dragging: boolean;
  canDrag: boolean;
  moveStages: StageInfo[];
  hiddenOnPhone: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  return (
    <section aria-label={`${stage.name}: ${deals.length} ${deals.length === 1 ? "negócio" : "negócios"}`} className={`w-full shrink-0 sm:w-[280px] ${hiddenOnPhone ? "max-sm:hidden" : ""}`}>
      <header className="px-1 pb-2.5">
        <div className="flex items-center gap-2">
          <h2 className="truncate text-base font-semibold text-white">{stage.name}</h2>
          <span className="rounded-full bg-[rgb(255_255_255/0.12)] px-2 py-px text-sm font-medium tabular-nums text-gray-50">{deals.length}</span>
          <span className="ml-auto text-[15px] font-semibold tabular-nums text-white">{money(Math.round(total), currency)}</span>
        </div>
        <div className="mt-2 flex items-center gap-2" title={`Probabilidade do estágio: ${stage.probability}%`}>
          <span className="h-[3px] flex-1 overflow-hidden rounded-full bg-[rgb(255_255_255/0.1)]">
            <span className="block h-full rounded-full bg-sky-300" style={{ width: `${stage.probability}%` }} />
          </span>
          <span className="text-[13px] tabular-nums text-gray-200">{stage.probability}%</span>
        </div>
      </header>
      <div
        ref={setNodeRef}
        className={`min-h-[420px] space-y-2.5 rounded-xl border-2 p-2 transition-[background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${
          isOver
            ? "border-solid border-(--brand-accent-2) bg-[rgb(216_180_254/0.08)]"
            : dragging
              ? "border-dashed border-white/25 bg-[rgb(0_0_0/0.22)]"
              : "border-transparent bg-[rgb(0_0_0/0.22)]"
        }`}
      >
        {deals.map((d) => <KanbanCard key={d.id} deal={d} today={today} canDrag={canDrag} moveStages={moveStages} />)}
        {deals.length === 0 && (
          <p className="flex h-24 items-center justify-center text-center text-[15px] text-gray-300">
            {dragging ? "Solte aqui" : "Nenhum negócio"}
          </p>
        )}
      </div>
    </section>
  );
}

function TerminalColumn({ stage, dragging }: { stage: StageInfo; dragging: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  const won = stage.probability === 100;
  const Icon = won ? Trophy : XCircle;
  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-xl border-2 px-3 text-center transition-[background-color,border-color] duration-150 motion-reduce:transition-none ${
        isOver
          ? won ? "border-solid border-emerald-300 bg-[rgb(52_211_153/0.14)]" : "border-solid border-rose-300 bg-[rgb(251_113_133/0.14)]"
          : dragging
            ? won ? "border-dashed border-emerald-300/60 bg-[rgb(0_0_0/0.22)]" : "border-dashed border-rose-300/60 bg-[rgb(0_0_0/0.22)]"
            : "border-dashed border-white/15 bg-[rgb(0_0_0/0.14)]"
      }`}
    >
      <Icon className={`h-6 w-6 ${won ? "text-emerald-300" : "text-rose-300"}`} aria-hidden />
      <span className="text-base font-semibold text-white">{stage.name}</span>
      <span className="text-[14px] text-gray-200">Solte aqui</span>
    </div>
  );
}

function KanbanCard({ deal, today, canDrag, moveStages }: { deal: DealListItem; today: string; canDrag: boolean; moveStages: StageInfo[] }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: deal.id, disabled: !canDrag });
  return (
    <div
      ref={setNodeRef}
      // With drag off (phone) dnd-kit would mark the whole card, menu included, as disabled.
      {...(canDrag ? { ...attributes, ...listeners } : {})}
      // Only keys pressed on the card itself start a keyboard drag (not on its links/buttons).
      onKeyDown={(e) => {
        if (e.target === e.currentTarget) listeners?.onKeyDown?.(e);
      }}
      aria-roledescription={canDrag ? "negócio arrastável" : undefined}
      aria-label={canDrag ? `${deal.title}, ${money(deal.value, deal.currency)}` : undefined}
      className={`rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-(--brand-accent-2) ${canDrag ? "cursor-grab active:cursor-grabbing" : ""} ${isDragging ? "opacity-40" : ""}`}
    >
      <CardBody deal={deal} today={today} moveStages={moveStages} />
    </div>
  );
}

function CardBody({ deal, today, moveStages, overlay = false }: { deal: DealListItem; today: string; moveStages?: StageInfo[]; overlay?: boolean }) {
  const s = dealSignals(deal, today);
  return (
    <article className="relative rounded-[10px] border border-white/12 bg-(--brand-surface) p-3 pl-4 transition-[border-color,background-color] duration-150 hover:border-white/30 hover:bg-[color-mix(in_srgb,var(--brand-surface)_90%,#d8b4fe)] motion-reduce:transition-none">
      <span className={`absolute inset-y-3 left-0 w-1 rounded-r-full ${ACCENT[s.tone]}`} aria-hidden />
      <div className="flex items-start gap-1">
        <Link
          href={`/deals/${deal.id}`}
          title={deal.title}
          onPointerDown={(e) => e.stopPropagation()}
          className={`line-clamp-2 min-w-0 flex-1 rounded text-[15px] font-semibold leading-snug text-white hover:underline underline-offset-4 ${FOCUS_RING}`}
        >
          {deal.title}
        </Link>
        {!overlay && <DealRowMenu deal={deal} moveStages={moveStages} className="-mr-1 -mt-1" />}
      </div>
      <p className="mt-1 text-base font-semibold tabular-nums text-white">{money(deal.value, deal.currency)}</p>
      <Counterparty deal={deal} stacked className="mt-1" />
      {deal.referredByPartner && <div className="mt-2"><ReferralPill partner={deal.referredByPartner} /></div>}
      <div className="mt-2.5">
        <NextActivity deal={deal} signals={s} today={today} compact />
      </div>
      {(s.closeOverdue || s.stalled) && (
        <p className="mt-2 flex flex-wrap gap-x-2 text-[13px]">
          {s.closeOverdue && <span className="text-rose-200">Previsão vencida</span>}
          {s.stalled && <span className="text-amber-200">Parado há {s.idleDays} d</span>}
        </p>
      )}
    </article>
  );
}

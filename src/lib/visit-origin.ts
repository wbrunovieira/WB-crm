/**
 * Why an in-person visit happened. Keep the values in sync with the backend VisitOrigin value
 * object. The line that matters is whether the client was expecting you.
 */
export const VISIT_ORIGINS = ["door_to_door", "scheduled_by_me", "scheduled_by_client", "return_visit"] as const;

export type VisitOriginValue = (typeof VISIT_ORIGINS)[number];

export const VISIT_ORIGIN_LABELS: Record<VisitOriginValue, string> = {
  door_to_door: "Porta a porta",
  scheduled_by_me: "Agendada por mim",
  scheduled_by_client: "Agendada pelo cliente",
  return_visit: "Retorno",
};

export function visitOriginLabel(value: string | null | undefined): string | null {
  return value ? (VISIT_ORIGIN_LABELS[value as VisitOriginValue] ?? value) : null;
}

interface VisitLike {
  id: string;
  type: string;
  completed: boolean;
  isPresential?: boolean;
  visitOrigin?: string | null;
  failedAt?: string | Date | null;
  skippedAt?: string | Date | null;
  completedAt?: string | Date | null;
  dueDate?: string | Date | null;
  createdAt?: string | Date | null;
}

/** A visit that actually happened: an in-person visit, or a presential meeting. */
function isDoneVisit(a: VisitLike): boolean {
  const inPerson = a.type === "physical_visit" || (a.type === "meeting" && (!!a.isPresential || !!a.visitOrigin));
  return inPerson && a.completed && !a.failedAt && !a.skippedAt;
}

const time = (a: VisitLike) => new Date(a.completedAt ?? a.dueDate ?? a.createdAt ?? 0).getTime();

/** Adds `visitNumber` (1, 2, 3…) to the visits of ONE record, oldest first. */
export function withVisitNumbers<T extends VisitLike>(activities: T[]): (T & { visitNumber?: number })[] {
  const numbers = new Map<string, number>();
  activities.filter(isDoneVisit).sort((a, b) => time(a) - time(b)).forEach((a, i) => numbers.set(a.id, i + 1));
  return activities.map((a) => (numbers.has(a.id) ? { ...a, visitNumber: numbers.get(a.id) } : a));
}

/** Why an in-person visit happened — same values as the backend VisitOrigin value object. */
export type VisitOrigin = "door_to_door" | "scheduled_by_me" | "scheduled_by_client" | "return_visit";

const LABELS: Record<VisitOrigin, string> = {
  door_to_door: "Porta a porta",
  scheduled_by_me: "Agendada por mim",
  scheduled_by_client: "Agendada pelo cliente",
  return_visit: "Retorno",
};

export function visitOriginLabel(value: string | null | undefined): string | null {
  return value ? (LABELS[value as VisitOrigin] ?? value) : null;
}

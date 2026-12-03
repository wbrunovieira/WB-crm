import { left, right, type Either } from "@/core/either";

/**
 * Why an in-person visit happened. The line that matters is whether the client was expecting
 * you: a planned but un-arranged round of the street is still door-to-door.
 *  - door_to_door: showed up without arranging (default of the mobile app)
 *  - scheduled_by_me: I made contact and booked it
 *  - scheduled_by_client: the client reached out and booked it
 *  - return_visit: second visit or later (e.g. presenting to a partner)
 */
export const VISIT_ORIGINS = ["door_to_door", "scheduled_by_me", "scheduled_by_client", "return_visit"] as const;

export type VisitOriginValue = (typeof VISIT_ORIGINS)[number];

/** Only in-person visits and meetings carry an origin. */
export function acceptsVisitOrigin(activityType: string): boolean {
  return activityType === "physical_visit" || activityType === "meeting";
}

export class VisitOrigin {
  private constructor(private readonly _value: VisitOriginValue) {}

  static create(raw: string): Either<Error, VisitOrigin> {
    const value = raw.trim().toLowerCase();
    if (!(VISIT_ORIGINS as readonly string[]).includes(value)) {
      return left(new Error(`Origem da visita inválida: "${raw}". Use: ${VISIT_ORIGINS.join(", ")}`));
    }
    return right(new VisitOrigin(value as VisitOriginValue));
  }

  get value(): VisitOriginValue {
    return this._value;
  }
}

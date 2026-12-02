import { left, right, type Either } from "@/core/either";

/**
 * Official activity types. One code per concept — every screen (web, mobile app,
 * timeline, last-contact, reports) filters by these exact strings, so a second
 * spelling of the same thing makes records silently disappear from some of them.
 * That happened with "visit" (web form) vs "physical_visit" (everything else).
 */
export const ACTIVITY_TYPES = [
  "call",
  "meeting",
  "email",
  "task",
  "whatsapp",
  "physical_visit",
  "instagram_dm",
  "linkedin",
  "campaign_email",
] as const;

export type ActivityTypeValue = (typeof ACTIVITY_TYPES)[number];

// Legacy codes and spellings that callers (old web forms, API clients, agents) send.
const ALIASES: Record<string, ActivityTypeValue> = {
  visit: "physical_visit",
  visita: "physical_visit",
  visita_presencial: "physical_visit",
  visita_fisica: "physical_visit",
  in_person_visit: "physical_visit",
  instagram: "instagram_dm",
  dm_instagram: "instagram_dm",
  reuniao: "meeting",
  ligacao: "call",
  tarefa: "task",
};

function canonicalKey(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function resolve(raw: string): ActivityTypeValue | undefined {
  const key = canonicalKey(raw);
  if ((ACTIVITY_TYPES as readonly string[]).includes(key)) return key as ActivityTypeValue;
  return ALIASES[key];
}

/**
 * Lenient form for internal writers (cadences, integrations): maps known aliases to the
 * official code and leaves anything else untouched, so it never fails a background job.
 */
export function normalizeActivityType(raw: string): string {
  return resolve(raw) ?? raw;
}

export class ActivityType {
  private constructor(private readonly _value: ActivityTypeValue) {}

  /** Strict form for user/API input: aliases are normalized, unknown types are rejected. */
  static create(raw: string | undefined | null): Either<Error, ActivityType> {
    if (!raw?.trim()) return left(new Error("Tipo da atividade é obrigatório"));
    const value = resolve(raw);
    if (!value) {
      return left(new Error(`Tipo de atividade inválido: "${raw}". Use: ${ACTIVITY_TYPES.join(", ")}`));
    }
    return right(new ActivityType(value));
  }

  get value(): ActivityTypeValue {
    return this._value;
  }

  toString(): string {
    return this._value;
  }
}

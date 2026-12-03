/**
 * Calendar days as the business sees them (America/Sao_Paulo). Grouping by the UTC date put
 * everything done after 21h on the next day. Brazil has had no daylight saving since 2019,
 * so the start of a day is a fixed -03:00.
 */
const TZ = "America/Sao_Paulo";

const dayFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** "YYYY-MM-DD" of an instant, in São Paulo. */
export function spDayKey(date: Date): string {
  return dayFormatter.format(date);
}

/** Like spDayKey, but a due date saved as a bare date (midnight UTC) keeps that date. */
export function spDueDayKey(date: Date): string {
  const iso = date.toISOString();
  return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : spDayKey(date);
}

export function spDayStart(dayKey: string): Date {
  return new Date(`${dayKey}T00:00:00-03:00`);
}

/** Every day key from `from` to `to`, inclusive. */
export function eachDayKey(from: string, to: string): string[] {
  const keys: string[] = [];
  for (let t = Date.parse(`${from}T12:00:00Z`); t <= Date.parse(`${to}T12:00:00Z`); t += 86_400_000) {
    keys.push(new Date(t).toISOString().slice(0, 10));
  }
  return keys;
}

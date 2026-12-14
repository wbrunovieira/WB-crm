import { spDayStart, spDueDayKey } from "@/core/date/sao-paulo-day";

/**
 * Date and time-of-day window over an activity's due date, in America/Sao_Paulo.
 *
 * `dateFrom`/`dateTo` come either as a bare "YYYY-MM-DD" (a calendar day in São Paulo) or as a
 * full ISO instant (mobile app, used as-is). `timeFrom`/`timeTo` are "HH:mm" (São Paulo
 * wall clock, `timeTo` exclusive; "24:00" means end of day).
 */
export interface DueWindow {
  dateFrom?: string;
  dateTo?: string;
  timeFrom?: string;
  timeTo?: string;
}

const BARE_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^(\d{1,2}):(\d{2})$/;

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Minutes since midnight of "HH:mm"; undefined when absent or malformed. */
export function parseClock(value?: string): number | undefined {
  const m = value ? HHMM.exec(value.trim()) : null;
  if (!m) return undefined;
  const minutes = Number(m[1]) * 60 + Number(m[2]);
  return minutes >= 0 && minutes <= 24 * 60 ? minutes : undefined;
}

/** A due date saved without a time (midnight UTC) — the time of day is unknown. */
function isUntimed(due: Date): boolean {
  return due.toISOString().endsWith("T00:00:00.000Z");
}

function spMinutes(due: Date): number {
  const parts = clock.formatToParts(due);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

/**
 * Loose DB bounds for the date part. A bare-date due (midnight UTC) sits BEFORE that day's
 * São Paulo midnight, so the lower bound is midnight UTC; the exact day match is done by
 * `matchesDueWindow` afterwards.
 */
export function dueDateBounds(w: DueWindow): { gte?: Date; lte?: Date } | undefined {
  const bounds: { gte?: Date; lte?: Date } = {};
  if (w.dateFrom) {
    bounds.gte = BARE_DATE.test(w.dateFrom) ? new Date(`${w.dateFrom}T00:00:00.000Z`) : new Date(w.dateFrom);
  }
  if (w.dateTo) {
    bounds.lte = BARE_DATE.test(w.dateTo)
      ? new Date(spDayStart(w.dateTo).getTime() + 86_400_000 - 1)
      : new Date(w.dateTo);
  }
  return bounds.gte || bounds.lte ? bounds : undefined;
}

export function hasTimeWindow(w: DueWindow): boolean {
  return parseClock(w.timeFrom) !== undefined || parseClock(w.timeTo) !== undefined;
}

/** Exact São Paulo day / time-of-day check, applied after the loose DB bounds. */
export function matchesDueWindow(due: Date | null, w: DueWindow): boolean {
  const bareFrom = w.dateFrom && BARE_DATE.test(w.dateFrom) ? w.dateFrom : undefined;
  const bareTo = w.dateTo && BARE_DATE.test(w.dateTo) ? w.dateTo : undefined;
  const timeFrom = parseClock(w.timeFrom);
  const timeTo = parseClock(w.timeTo);
  if (!bareFrom && !bareTo && timeFrom === undefined && timeTo === undefined) return true;
  if (!due) return false;

  if (bareFrom || bareTo) {
    const day = spDueDayKey(due);
    if (bareFrom && day < bareFrom) return false;
    if (bareTo && day > bareTo) return false;
  }

  // Untimed due dates have no time of day — keep them rather than silently hiding them.
  if ((timeFrom !== undefined || timeTo !== undefined) && !isUntimed(due)) {
    const minutes = spMinutes(due);
    if (timeFrom !== undefined && minutes < timeFrom) return false;
    if (timeTo !== undefined && minutes >= timeTo) return false;
  }
  return true;
}

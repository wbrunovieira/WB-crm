/** Time-of-day periods for the activities list (São Paulo wall clock, `to` exclusive). */
export const TIME_PERIODS = [
  { key: "morning", label: "Manhã", from: "06:00", to: "12:00" },
  { key: "afternoon", label: "Tarde", from: "12:00", to: "18:00" },
  { key: "evening", label: "Noite", from: "18:00", to: "24:00" },
] as const;

/** "YYYY-MM-DD" of `now` in São Paulo (the UTC date is already "tomorrow" after 21h). */
export function spToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
}

/** The period the São Paulo clock is in right now (before 06h counts as morning). */
export function currentPeriod(now: Date = new Date()): (typeof TIME_PERIODS)[number] {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(now),
  );
  if (hour >= 18) return TIME_PERIODS[2];
  if (hour >= 12) return TIME_PERIODS[1];
  return TIME_PERIODS[0];
}

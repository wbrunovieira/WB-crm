import { describe, it, expect } from "vitest";
import { dueDateBounds, matchesDueWindow, parseClock, hasTimeWindow } from "@/domain/activities/enterprise/due-window";

// São Paulo is UTC-3 all year (no DST since 2019).
const sp = (iso: string) => new Date(`${iso}-03:00`);

describe("due-window", () => {
  describe("parseClock", () => {
    it("parses HH:mm and rejects garbage", () => {
      expect(parseClock("18:30")).toBe(18 * 60 + 30);
      expect(parseClock("24:00")).toBe(1440);
      expect(parseClock("25:00")).toBeUndefined();
      expect(parseClock("tarde")).toBeUndefined();
      expect(parseClock(undefined)).toBeUndefined();
    });
  });

  describe("day filter (São Paulo)", () => {
    const w = { dateFrom: "2026-12-14", dateTo: "2026-12-14" };

    it("keeps an evening activity of that day (after 21h SP, already the next day in UTC)", () => {
      expect(matchesDueWindow(sp("2026-12-14T22:30:00"), w)).toBe(true);
    });

    it("drops last night's late activity that falls on the same UTC day", () => {
      expect(matchesDueWindow(sp("2026-12-13T22:30:00"), w)).toBe(false);
    });

    it("keeps a date-only due (midnight UTC) on its own day", () => {
      expect(matchesDueWindow(new Date("2026-12-14T00:00:00.000Z"), w)).toBe(true);
      expect(matchesDueWindow(new Date("2026-12-15T00:00:00.000Z"), w)).toBe(false);
    });

    it("drops activities without a due date when a day is requested", () => {
      expect(matchesDueWindow(null, w)).toBe(false);
    });

    it("DB bounds contain every such activity", () => {
      const b = dueDateBounds(w)!;
      expect(b.gte!.getTime()).toBeLessThanOrEqual(new Date("2026-12-14T00:00:00.000Z").getTime());
      expect(b.lte!.getTime()).toBeGreaterThanOrEqual(sp("2026-12-14T23:59:59").getTime());
      expect(b.lte!.getTime()).toBeLessThan(sp("2026-12-15T00:00:00").getTime());
    });

    it("uses a full ISO instant as-is", () => {
      const b = dueDateBounds({ dateFrom: "2026-12-14T03:00:00.000Z", dateTo: "2026-12-15T03:00:00.000Z" })!;
      expect(b.gte!.toISOString()).toBe("2026-12-14T03:00:00.000Z");
      expect(b.lte!.toISOString()).toBe("2026-12-15T03:00:00.000Z");
    });
  });

  describe("time-of-day filter (São Paulo)", () => {
    const afternoon = { timeFrom: "12:00", timeTo: "18:00" };
    const evening = { timeFrom: "18:00", timeTo: "24:00" };

    it("matches the afternoon window, end exclusive", () => {
      expect(matchesDueWindow(sp("2026-12-14T12:00:00"), afternoon)).toBe(true);
      expect(matchesDueWindow(sp("2026-12-14T17:59:00"), afternoon)).toBe(true);
      expect(matchesDueWindow(sp("2026-12-14T18:00:00"), afternoon)).toBe(false);
      expect(matchesDueWindow(sp("2026-12-14T09:00:00"), afternoon)).toBe(false);
    });

    it("evening runs to end of day", () => {
      expect(matchesDueWindow(sp("2026-12-14T23:30:00"), evening)).toBe(true);
      expect(matchesDueWindow(sp("2026-12-14T17:00:00"), evening)).toBe(false);
    });

    it("keeps untimed (date-only) activities instead of hiding them", () => {
      expect(matchesDueWindow(new Date("2026-12-14T00:00:00.000Z"), afternoon)).toBe(true);
    });

    it("drops activities without a due date", () => {
      expect(matchesDueWindow(null, afternoon)).toBe(false);
    });

    it("combines with the day", () => {
      const w = { dateFrom: "2026-12-14", dateTo: "2026-12-14", ...afternoon };
      expect(matchesDueWindow(sp("2026-12-14T15:00:00"), w)).toBe(true);
      expect(matchesDueWindow(sp("2026-12-15T15:00:00"), w)).toBe(false);
    });
  });

  it("no filters means everything matches", () => {
    expect(matchesDueWindow(null, {})).toBe(true);
    expect(hasTimeWindow({})).toBe(false);
  });
});

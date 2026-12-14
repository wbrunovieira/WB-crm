import { describe, it, expect } from "vitest";
import { currentPeriod, spToday } from "@/lib/activity-time-windows";

describe("activity-time-windows", () => {
  it("spToday uses the São Paulo date, not the UTC one", () => {
    // 22:30 in São Paulo on 14/12 is already 15/12 in UTC.
    expect(spToday(new Date("2026-12-15T01:30:00.000Z"))).toBe("2026-12-14");
  });

  it("currentPeriod follows the São Paulo clock", () => {
    expect(currentPeriod(new Date("2026-12-14T12:00:00.000Z")).key).toBe("morning"); // 09:00
    expect(currentPeriod(new Date("2026-12-14T18:00:00.000Z")).key).toBe("afternoon"); // 15:00
    expect(currentPeriod(new Date("2026-12-14T23:00:00.000Z")).key).toBe("evening"); // 20:00
    expect(currentPeriod(new Date("2026-12-14T05:00:00.000Z")).key).toBe("morning"); // 02:00
  });
});

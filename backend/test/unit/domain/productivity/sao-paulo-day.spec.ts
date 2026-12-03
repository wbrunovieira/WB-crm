import { describe, it, expect } from "vitest";
import { spDayKey, spDueDayKey, spDayStart, eachDayKey } from "@/core/date/sao-paulo-day";

describe("dias no fuso de São Paulo", () => {
  it("23h em São Paulo continua no mesmo dia (já é o dia seguinte em UTC)", () => {
    expect(spDayKey(new Date("2026-12-02T02:00:00Z"))).toBe("2026-12-01");
  });

  it("vencimento só com data (meia-noite UTC) não volta um dia", () => {
    expect(spDueDayKey(new Date("2026-12-01T00:00:00.000Z"))).toBe("2026-12-01");
    expect(spDueDayKey(new Date("2026-12-01T02:00:00.000Z"))).toBe("2026-11-30");
  });

  it("início do dia é 03:00 UTC", () => {
    expect(spDayStart("2026-12-01").toISOString()).toBe("2026-12-01T03:00:00.000Z");
  });

  it("lista os dias do intervalo, inclusive", () => {
    expect(eachDayKey("2026-11-29", "2026-12-01")).toEqual(["2026-11-29", "2026-11-30", "2026-12-01"]);
  });
});

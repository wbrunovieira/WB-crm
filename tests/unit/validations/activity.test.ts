import { describe, it, expect } from "vitest";
import { activityTypeEnum, ACTIVITY_TYPE_LABELS } from "@/lib/validations/activity";

describe("activityTypeEnum", () => {
  it("usa physical_visit para visita presencial (o código que o app e a timeline reconhecem)", () => {
    expect(activityTypeEnum.safeParse("physical_visit").success).toBe(true);
    expect(ACTIVITY_TYPE_LABELS.physical_visit).toBe("Visita Presencial");
  });

  it("usa instagram_dm para Instagram", () => {
    expect(activityTypeEnum.safeParse("instagram_dm").success).toBe(true);
  });

  it('não aceita mais os códigos antigos "visit" e "instagram"', () => {
    expect(activityTypeEnum.safeParse("visit").success).toBe(false);
    expect(activityTypeEnum.safeParse("instagram").success).toBe(false);
  });
});

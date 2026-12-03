import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ProductivityView } from "@/components/productivity/ProductivityView";
import { METRIC_COLUMNS, lastDaysRange, type ProductivityReport } from "@/lib/productivity";

const zero = () => Object.fromEntries(METRIC_COLUMNS.map((c) => [c.key, { count: 0, items: [] }])) as unknown as ProductivityReport["days"][number]["metrics"];

function report(): ProductivityReport {
  const metrics = zero();
  metrics.doorVisits = { count: 2, items: [{ kind: "lead", id: "l1", name: "Academia X" }] };
  return { days: [{ date: "2026-12-02", metrics }], totals: Object.fromEntries(METRIC_COLUMNS.map((c) => [c.key, metrics[c.key].count])) as ProductivityReport["totals"] };
}

describe("ProductivityView", () => {
  it("clicar no número lista os registros com link", () => {
    render(<ProductivityView report={report()} from="2026-12-02" to="2026-12-02" />);
    fireEvent.click(screen.getByRole("button", { name: /Porta a porta em/ }));
    expect(screen.getByRole("link", { name: "Academia X" }).getAttribute("href")).toBe("/leads/l1");
  });
});

describe("ProductivityView sem relatório", () => {
  it("mantém os campos de data para corrigir o período", () => {
    render(<ProductivityView report={null} from="2026-01-01" to="2026-12-02" />);
    expect(screen.getByLabelText("De")).toBeTruthy();
    expect(screen.getByText(/Não foi possível carregar/)).toBeTruthy();
  });
});

describe("lastDaysRange", () => {
  it("usa o dia de São Paulo (23h de 02/12 ainda é 02/12)", () => {
    expect(lastDaysRange(7, new Date("2026-12-03T02:00:00Z"))).toEqual({ from: "2026-11-26", to: "2026-12-02" });
  });
});

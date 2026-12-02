import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { LeadsFilters } from "@/components/leads/LeadsFilters";

const replace = vi.fn();

beforeEach(() => {
  replace.mockReset();
  vi.mocked(useRouter).mockReturnValue({ push: vi.fn(), replace, refresh: vi.fn() } as never);
  vi.mocked(usePathname).mockReturnValue("/leads");
  vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams("page=3&status=new") as never);
});

describe("LeadsFilters — Segmento", () => {
  it("lista os segmentos recebidos, mais 'Todos' e 'Sem segmento'", () => {
    render(<LeadsFilters segments={["Academia", "Escola de Lutas"]} />);
    const select = screen.getByDisplayValue("Todos os segmentos");
    const options = Array.from((select as HTMLSelectElement).options).map((o) => o.textContent);
    expect(options).toEqual(["Todos os segmentos", "Sem segmento", "Academia", "Escola de Lutas"]);
  });

  it("filtra pelo segmento escolhido, mantém os outros filtros e volta para a página 1", () => {
    render(<LeadsFilters segments={["Academia"]} />);
    fireEvent.change(screen.getByDisplayValue("Todos os segmentos"), { target: { value: "Academia" } });
    expect(replace).toHaveBeenCalledWith("/leads?status=new&segment=Academia");
  });

  it("'Todos os segmentos' remove o filtro", () => {
    vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams("segment=Academia") as never);
    render(<LeadsFilters segments={["Academia"]} />);
    fireEvent.change(screen.getByDisplayValue("Academia"), { target: { value: "" } });
    expect(replace).toHaveBeenCalledWith("/leads?");
  });
});

import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import WhatsAppMessageLog from "@/components/whatsapp/WhatsAppMessageLog";

vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { accessToken: "t" } } }),
}));

describe("WhatsAppMessageLog — cores do balão", () => {
  it("fixa fundo claro no balão recebido via style (globals.css força bg-white para escuro)", () => {
    const { container } = render(
      <WhatsAppMessageLog description={"[17:07] Cliente: Olá, tudo bem?"} />,
    );
    const bubble = Array.from(container.querySelectorAll<HTMLElement>("div")).find((d) =>
      d.textContent?.includes("Olá, tudo bem?") && d.style.color,
    );
    expect(bubble?.style.backgroundColor).toBe("#FFFFFF");
    expect(bubble?.style.color).toBe("#111827");
  });

  it("mantém o verde do balão enviado por você", () => {
    const { container } = render(
      <WhatsAppMessageLog description={"[17:09] Você: Obrigado"} />,
    );
    const bubble = Array.from(container.querySelectorAll<HTMLElement>("div")).find((d) =>
      d.textContent?.includes("Obrigado") && d.style.color,
    );
    expect(bubble?.style.backgroundColor).toBe("#DCF8C6");
  });

  it("mostra anotação livre (sem cabeçalho de conversa) em texto escuro legível", () => {
    const { container } = render(
      <WhatsAppMessageLog description={"Acertar as páginas do site com o Bruno Becker"} />,
    );
    const note = container.querySelector<HTMLElement>("p");
    expect(note?.textContent).toContain("Acertar as páginas");
    expect(note?.style.color).toBe("#111827");
  });
});

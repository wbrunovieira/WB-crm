import type { TemplateChannel, TemplateContext } from "./template-context";
import { displayName, firstName } from "./name-rules";

/**
 * THE single catalog of template variables (WhatsApp, Gmail, campaigns).
 *
 * To add a variable: add one entry here (and, if the value comes from a field
 * not yet in TemplateContext, map it in the context repository). The admin
 * picker, the API (`GET /templates/variables`), validation and rendering all
 * read from this list.
 */
export interface TemplateVariable {
  /** Canonical key, written in templates as {{key}}. snake_case, pt-BR. */
  key: string;
  /** Alternative spellings accepted when rendering (legacy/English). */
  aliases?: string[];
  label: string;
  description: string;
  group: "Destinatário" | "Empresa" | "Remetente" | "Data" | "Campanha";
  /** Value shown in previews / docs. */
  example: string;
  /** Channels where the variable exists. Undefined = all channels. */
  channels?: TemplateChannel[];
  resolve: (ctx: TemplateContext) => string | null | undefined;
}

const TZ = "America/Sao_Paulo";

function hourInSaoPaulo(date: Date): number {
  const hour = new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: TZ }).format(date);
  return Number(hour);
}

function recipientDisplay(ctx: TemplateContext): string {
  return displayName(ctx.recipient.name);
}

export const TEMPLATE_VARIABLES: TemplateVariable[] = [
  // ── Destinatário ────────────────────────────────────────────────────────────
  {
    key: "nome",
    aliases: ["name", "nome_cliente", "cliente"],
    label: "Nome",
    description: "Nome do contato (sem o slogan depois de \"|\" ou \" - \")",
    group: "Destinatário",
    example: "Bruna Oliveira",
    resolve: recipientDisplay,
  },
  {
    key: "primeiro_nome",
    aliases: ["first_name", "primeiro"],
    label: "Primeiro nome",
    description: "Primeira palavra do nome, sem Dr./Dra./Sr./Sra.",
    group: "Destinatário",
    example: "Bruna",
    resolve: (ctx) => firstName(ctx.recipient.name),
  },
  {
    key: "cargo",
    aliases: ["role"],
    label: "Cargo",
    description: "Cargo do contato",
    group: "Destinatário",
    example: "Sócia",
    resolve: (ctx) => ctx.recipient.role,
  },
  {
    key: "email",
    label: "E-mail",
    description: "E-mail do destinatário",
    group: "Destinatário",
    example: "contato@exemplo.com.br",
    resolve: (ctx) => ctx.recipient.email,
  },
  {
    key: "telefone",
    aliases: ["phone", "whatsapp"],
    label: "Telefone",
    description: "Telefone/WhatsApp do destinatário",
    group: "Destinatário",
    example: "+55 75 98834-2729",
    resolve: (ctx) => ctx.recipient.phone,
  },

  // ── Empresa ─────────────────────────────────────────────────────────────────
  {
    key: "empresa",
    aliases: ["company", "escritorio"],
    label: "Empresa",
    description: "Nome completo da empresa/escritório (como está no CRM)",
    group: "Empresa",
    example: "Bruna Oliveira | Advogada Criminalista",
    resolve: (ctx) => ctx.company.name,
  },
  {
    key: "cidade",
    aliases: ["city"],
    label: "Cidade",
    description: "Cidade da empresa",
    group: "Empresa",
    example: "Muritiba",
    resolve: (ctx) => ctx.company.city,
  },
  {
    key: "estado",
    aliases: ["state", "uf"],
    label: "Estado",
    description: "Estado da empresa",
    group: "Empresa",
    example: "Bahia",
    resolve: (ctx) => ctx.company.state,
  },
  {
    key: "bairro",
    aliases: ["regiao"],
    label: "Bairro/Região",
    description: "Bairro ou região da empresa",
    group: "Empresa",
    example: "Centro",
    resolve: (ctx) => ctx.company.neighborhood,
  },
  {
    key: "endereco",
    aliases: ["address"],
    label: "Endereço",
    description: "Endereço da empresa",
    group: "Empresa",
    example: "R. Geraldino Almeida, Centro",
    resolve: (ctx) => ctx.company.address,
  },
  {
    key: "segmento",
    aliases: ["setor", "segment"],
    label: "Segmento",
    description: "Segmento comercial",
    group: "Empresa",
    example: "Advocacia criminal",
    resolve: (ctx) => ctx.company.segment,
  },
  {
    key: "site",
    aliases: ["website"],
    label: "Site",
    description: "Site da empresa",
    group: "Empresa",
    example: "www.exemplo.com.br",
    resolve: (ctx) => ctx.company.website,
  },
  {
    key: "nota_google",
    aliases: ["nota", "rating"],
    label: "Nota no Google",
    description: "Nota média no Google (ex.: 4,9)",
    group: "Empresa",
    example: "4,9",
    resolve: (ctx) =>
      ctx.company.rating == null
        ? null
        : ctx.company.rating.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  },
  {
    key: "avaliacoes",
    aliases: ["reviews", "total_avaliacoes"],
    label: "Nº de avaliações",
    description: "Quantidade de avaliações no Google",
    group: "Empresa",
    example: "33",
    resolve: (ctx) => (ctx.company.reviewsCount == null ? null : String(ctx.company.reviewsCount)),
  },

  // ── Remetente ───────────────────────────────────────────────────────────────
  {
    key: "usuario",
    aliases: ["meu_nome", "remetente"],
    label: "Meu nome",
    description: "Seu nome (quem está enviando)",
    group: "Remetente",
    example: "Bruno Vieira",
    resolve: (ctx) => ctx.sender.name,
  },
  {
    key: "meu_email",
    label: "Meu e-mail",
    description: "Seu e-mail",
    group: "Remetente",
    example: "bruno@wbdigitalsolutions.com",
    resolve: (ctx) => ctx.sender.email,
  },

  // ── Data ────────────────────────────────────────────────────────────────────
  {
    key: "data",
    aliases: ["hoje", "date"],
    label: "Data de hoje",
    description: "Data atual (dd/mm/aaaa)",
    group: "Data",
    example: "28/11/2026",
    resolve: (ctx) => ctx.now.toLocaleDateString("pt-BR", { timeZone: TZ }),
  },
  {
    key: "dia_semana",
    label: "Dia da semana",
    description: "Dia da semana por extenso (ex.: segunda-feira)",
    group: "Data",
    example: "sábado",
    resolve: (ctx) => ctx.now.toLocaleDateString("pt-BR", { weekday: "long", timeZone: TZ }),
  },
  {
    key: "cumprimento",
    aliases: ["bom_dia"],
    label: "Bom dia / Boa tarde / Boa noite",
    description: "Cumprimento conforme a hora do envio (horário de Brasília)",
    group: "Data",
    example: "Bom dia",
    resolve: (ctx) => {
      const h = hourInSaoPaulo(ctx.now);
      if (h >= 5 && h < 12) return "Bom dia";
      if (h >= 12 && h < 18) return "Boa tarde";
      return "Boa noite";
    },
  },

  // ── Campanha ────────────────────────────────────────────────────────────────
  {
    key: "saudacao",
    aliases: ["greeting"],
    label: "Saudação",
    description: "Primeiro nome ou, sem nome, o nome da empresa",
    group: "Campanha",
    example: "Bruna",
    channels: ["email", "campaign"],
    resolve: (ctx) => firstName(ctx.recipient.name) || ctx.company.name,
  },
  {
    key: "link_descadastro",
    aliases: ["unsubscribe_link"],
    label: "Link de descadastro",
    description: "Link para sair da lista (só em campanhas)",
    group: "Campanha",
    example: "https://…/unsubscribe/…",
    channels: ["campaign"],
    resolve: (ctx) => ctx.links?.unsubscribe,
  },
];

/** Normalizes how a key is written: "Primeiro-Nome " → "primeiro_nome", "avaliações" → "avaliacoes". */
export function normalizeKey(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

const BY_KEY = new Map<string, TemplateVariable>();
for (const v of TEMPLATE_VARIABLES) {
  BY_KEY.set(normalizeKey(v.key), v);
  for (const a of v.aliases ?? []) BY_KEY.set(normalizeKey(a), v);
}

/** Finds a variable by key or alias (any spelling normalizeKey accepts). */
export function findVariable(rawKey: string): TemplateVariable | undefined {
  return BY_KEY.get(normalizeKey(rawKey));
}

export function isAvailableIn(variable: TemplateVariable, channel: TemplateChannel): boolean {
  return !variable.channels || variable.channels.includes(channel);
}

/** Context filled with each variable's example — used for template previews. */
export function sampleContext(now: Date = new Date()): TemplateContext {
  return {
    recipient: { name: "Dra. Bruna Oliveira", email: "contato@exemplo.com.br", phone: "+55 75 98834-2729", role: "Sócia" },
    company: {
      name: "Bruna Oliveira | Advogada Criminalista",
      city: "Muritiba",
      state: "Bahia",
      neighborhood: "Centro",
      address: "R. Geraldino Almeida, Centro",
      segment: "Advocacia criminal",
      website: "www.exemplo.com.br",
      rating: 4.9,
      reviewsCount: 33,
    },
    sender: { name: "Bruno Vieira", email: "bruno@wbdigitalsolutions.com" },
    links: { unsubscribe: "https://exemplo.com/descadastro" },
    now,
  };
}

import {
  LayoutDashboard, Users, Building2, Handshake, GitBranch, DollarSign, FolderKanban,
  Layers, CheckSquare, Settings, BarChart3, TrendingUp, ScanSearch, MessageCircle,
  BrainCircuit, Flame, Send, Bot, Activity, Contact, Megaphone, LineChart, ShieldCheck,
  type LucideIcon,
} from "lucide-react";

export interface NavLinkItem {
  name: string;
  href: string;
  icon: LucideIcon;
  /** One-line hint shown under the label inside dropdowns */
  description?: string;
  external?: boolean;
}

export interface NavGroup {
  id: string;
  label: string;
  icon: LucideIcon;
  items: NavLinkItem[];
}

/** Daily-work targets: always visible in the header, never inside a dropdown. */
export const PRIMARY_ITEMS: NavLinkItem[] = [
  { name: "Atividades", href: "/activities", icon: CheckSquare },
  { name: "Negócios", href: "/deals", icon: DollarSign },
];

/** Top-level link shown next to the primary pair (desktop >= lg). */
export const SECONDARY_ITEMS: NavLinkItem[] = [
  { name: "Leads", href: "/leads", icon: Users },
];

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "people",
    label: "Pessoas",
    icon: Contact,
    items: [
      { name: "Prospectos", href: "/leads/prospects", icon: ScanSearch, description: "Empresas encontradas na prospecção" },
      { name: "Contatos", href: "/contacts", icon: Users, description: "Pessoas de organizações e leads" },
      { name: "Organizações", href: "/organizations", icon: Building2, description: "Clientes e empresas convertidas" },
      { name: "Parceiros", href: "/partners", icon: Handshake, description: "Indicadores e parcerias" },
    ],
  },
  {
    id: "sales",
    label: "Vendas",
    icon: LineChart,
    items: [
      { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard, description: "Visão geral do período" },
      { name: "Pipeline", href: "/pipeline", icon: Layers, description: "Kanban dos negócios por etapa" },
      { name: "Pipelines", href: "/pipelines", icon: GitBranch, description: "Configurar funis e etapas" },
      { name: "Funil", href: "/calls", icon: TrendingUp, description: "Funil de ligações" },
      { name: "SPICED", href: "/call-analyses", icon: BrainCircuit, description: "Análise das ligações por IA" },
      { name: "Produtividade", href: "/productivity", icon: Activity, description: "Seu ritmo de trabalho" },
    ],
  },
  {
    id: "outreach",
    label: "Campanhas",
    icon: Megaphone,
    items: [
      { name: "Campanhas", href: "/campaigns", icon: MessageCircle, description: "Disparos por WhatsApp" },
      { name: "Campanhas Email", href: "/email-campaigns", icon: Send, description: "Disparos por e-mail" },
      { name: "Aquecimento", href: "/email-warming", icon: Flame, description: "Aquecer caixas de e-mail" },
      { name: "Bot Flows", href: "/bot-flows", icon: Bot, description: "Fluxos automáticos do bot" },
    ],
  },
  {
    id: "management",
    label: "Gestão",
    icon: ShieldCheck,
    items: [
      { name: "Manager", href: "/admin/manager", icon: BarChart3, description: "Visão da equipe" },
      { name: "Admin", href: "/admin", icon: Settings, description: "Produtos, tecnologias e cadastros" },
      {
        name: "Projetos",
        href: "https://projects.wbdigitalsolutions.com/projects",
        icon: FolderKanban,
        description: "Abre o gerenciador de projetos",
        external: true,
      },
    ],
  },
];

// Routes restricted by role (roles that CANNOT access)
const restrictedRoutes: Record<string, string[]> = {
  "/pipelines": ["sdr", "closer"],
};

// Routes only for admins
const adminOnlyRoutes = ["/admin/manager"];

export function isItemVisible(href: string, role?: string): boolean {
  const userRole = role?.toLowerCase() || "";
  if (restrictedRoutes[href]?.includes(userRole)) return false;
  if (adminOnlyRoutes.includes(href) && userRole !== "admin") return false;
  return true;
}

export function visibleGroups(role?: string): NavGroup[] {
  return NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => isItemVisible(i.href, role)),
  })).filter((g) => g.items.length > 0);
}

export function isActive(pathname: string, item: Pick<NavLinkItem, "href" | "external">): boolean {
  const { href } = item;
  if (item.external) return false;
  if (href === "/dashboard") return pathname === "/dashboard";
  // Manager has its own check - exact match only
  if (href === "/admin/manager") return pathname === "/admin/manager";
  // Admin matches any /admin path except /admin/manager
  if (href === "/admin") return pathname.startsWith("/admin") && pathname !== "/admin/manager";
  // /leads should not match /leads/prospects (which has its own item)
  if (href === "/leads") return pathname.startsWith("/leads") && !pathname.startsWith("/leads/prospects");
  return pathname.startsWith(href);
}

export function isGroupActive(pathname: string, group: NavGroup): boolean {
  return group.items.some((i) => isActive(pathname, i));
}

export function initials(name?: string | null, email?: string | null): string {
  const base = (name || email || "?").trim();
  const parts = base.split(/[\s@._-]+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : base.slice(0, 2);
  return letters.toUpperCase();
}

export const ROLE_LABEL: Record<string, string> = {
  admin: "Administrador",
  sdr: "SDR",
  closer: "Closer",
};

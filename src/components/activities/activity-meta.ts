/** Per-type label and the (light, dark-theme-safe) colours used by chips and row icons. */
export const TYPE_META: Record<string, { label: string; text: string; tint: string }> = {
  call: { label: "Ligações", text: "text-sky-300", tint: "bg-[rgb(56_189_248/0.14)]" },
  meeting: { label: "Reuniões", text: "text-violet-300", tint: "bg-[rgb(167_139_250/0.16)]" },
  email: { label: "E-mails", text: "text-emerald-300", tint: "bg-[rgb(52_211_153/0.14)]" },
  task: { label: "Tarefas", text: "text-orange-300", tint: "bg-[rgb(251_146_60/0.14)]" },
  whatsapp: { label: "WhatsApp", text: "text-green-300", tint: "bg-[rgb(74_222_128/0.14)]" },
  physical_visit: { label: "Visitas", text: "text-rose-300", tint: "bg-[rgb(251_113_133/0.16)]" },
  instagram_dm: { label: "Instagram", text: "text-pink-300", tint: "bg-[rgb(244_114_182/0.16)]" },
};

export const TYPE_ORDER = ["call", "whatsapp", "physical_visit", "email", "meeting", "task", "instagram_dm"] as const;

export function typeMeta(type: string) {
  return TYPE_META[type] ?? (type === "visit" ? TYPE_META.physical_visit : type === "instagram" ? TYPE_META.instagram_dm : TYPE_META.task);
}

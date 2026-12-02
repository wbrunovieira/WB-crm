import { z } from "zod";

// Activity types enum - used for validation and UI.
// Keep in sync with the backend ActivityType value object: an in-person visit is
// "physical_visit" (the mobile app, timeline and last-contact only know this one) and an
// Instagram DM is "instagram_dm". The old "visit"/"instagram" codes are normalized by the API.
export const activityTypeEnum = z.enum([
  "call",
  "meeting",
  "email",
  "task",
  "whatsapp",
  "physical_visit",
  "instagram_dm",
  "linkedin",
]);

export type ActivityType = z.infer<typeof activityTypeEnum>;

// Labels for activity types (Portuguese)
export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  call: "Ligação",
  meeting: "Reunião",
  email: "Email",
  task: "Tarefa",
  whatsapp: "WhatsApp",
  physical_visit: "Visita Presencial",
  instagram_dm: "Instagram",
  linkedin: "LinkedIn",
};

export const activitySchema = z.object({
  type: activityTypeEnum.describe("Tipo de atividade é obrigatório"),
  subject: z.string().min(2, "Assunto deve ter no mínimo 2 caracteres"),
  description: z.string().optional(),
  dueDate: z.date().optional().nullable(),
  completed: z.boolean().default(false),
  dealId: z.string().optional().nullable(),
  contactId: z.string().optional().nullable(),
  contactIds: z.array(z.string()).optional().nullable(),
  leadContactIds: z.array(z.string()).optional().nullable(),
  leadId: z.string().optional().nullable(),
  partnerId: z.string().optional().nullable(),
  callContactType: z.enum(["gatekeeper", "decisor"]).optional().nullable(),
  meetingNoShow: z.boolean().default(false).optional(),
});

export type ActivityFormData = z.infer<typeof activitySchema>;

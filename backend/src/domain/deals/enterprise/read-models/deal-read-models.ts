/** The earliest pending (not completed, failed or skipped) activity of a deal. */
export interface DealNextActivity {
  id: string;
  subject: string;
  type: string;
  dueDate: Date | null;
}

export interface DealSummary {
  id: string;
  ownerId: string;
  title: string;
  description: string | null;
  value: number;
  currency: string;
  status: string;
  closedAt: Date | null;
  stageId: string;
  contactId: string | null;
  organizationId: string | null;
  leadId: string | null;
  partnerId: string | null;
  referredByPartnerId: string | null;
  expectedCloseDate: Date | null;
  createdAt: Date;
  updatedAt: Date;

  // Relations
  owner: { id: string; name: string; email: string } | null;
  stage: { id: string; name: string; probability: number; pipeline?: { id: string; name: string } } | null;
  contact: { id: string; name: string; email: string | null } | null;
  organization: { id: string; name: string } | null;
  lead: { id: string; businessName: string } | null;
  partner: { id: string; name: string } | null;
  referredByPartner: { id: string; name: string } | null;
  _count: { activities: number; dealProducts: number };
  /** Next pending activity (null when the deal has none). Lets the list flag deals without a next step. */
  nextActivity: DealNextActivity | null;
}

export interface DealDetail extends Omit<DealSummary, "nextActivity"> {
  // Relations
  activities: Array<{
    id: string;
    type: string;
    subject: string;
    completed: boolean;
    dueDate: Date | null;
    createdAt: Date;
    whatsappMessages?: Array<{
      id: string;
      fromMe: boolean;
      pushName: string | null;
      timestamp: number;
      messageType: string;
      mediaDriveId: string | null;
      mediaMimeType: string | null;
      mediaLabel: string | null;
      mediaTranscriptText: string | null;
    }>;
  }>;
  dealProducts: Array<{
    id: string;
    productId: string;
    product: { id: string; name: string } | null;
    quantity: number;
    unitPrice: number;
    discount: number;
    description: string | null;
  }>;
  stageHistory: Array<{
    id: string;
    fromStageId: string | null;
    toStageId: string;
    changedById: string;
    changedAt: Date;
    fromStage: { id: string; name: string } | null;
    toStage: { id: string; name: string } | null;
    changedBy: { id: string; name: string | null; email: string } | null;
  }>;
}

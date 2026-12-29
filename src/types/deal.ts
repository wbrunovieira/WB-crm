import type { Activity } from "./activity";

export interface DealNextActivity {
  id: string;
  subject: string;
  type: string;
  dueDate: string | null;
}

export interface DealListItem {
  id: string;
  title: string;
  value: number;
  currency: string;
  status: string;
  expectedCloseDate: string | null;
  closedAt?: string | null;
  contact: { id: string; name: string } | null;
  organization: { id: string; name: string } | null;
  lead?: { id: string; businessName: string } | null;
  partner?: { id: string; name: string } | null;
  referredByPartner?: { id: string; name: string } | null;
  stage: { id: string; name: string; probability?: number; pipeline: { id: string; name: string } };
  createdAt: string;
  updatedAt?: string;
  owner?: { id: string; name: string; email?: string | null };
  /** Next pending activity; undefined when the API did not send it (older backend). */
  nextActivity?: DealNextActivity | null;
}

export interface DealContact {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  role?: string | null;
}

export interface DealOrganization {
  id: string;
  name: string;
}

export interface DealOwner {
  id: string;
  name: string;
  email?: string | null;
}

export interface DealStageChange {
  id: string;
  fromStage: { id: string; name: string } | null;
  toStage: { id: string; name: string };
  changedBy: { id: string; name: string | null; email: string };
  changedAt: string;
}

export interface Deal {
  id: string;
  title: string;
  description: string | null;
  value: number;
  currency: string;
  status: string;
  stageId: string;
  contactId: string | null;
  organizationId: string | null;
  leadId?: string | null;
  expectedCloseDate: string | null;
  createdAt: string;
  owner: DealOwner;
  contact?: DealContact | null;
  organization?: DealOrganization | null;
  activities: Activity[];
  stageHistory?: DealStageChange[];
}

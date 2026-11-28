import type { EmailCampaignRecipient } from "../../enterprise/entities/email-campaign-recipient.entity";
import { renderTemplate } from "@/domain/templates/enterprise/template-renderer";
import type { TemplateContext } from "@/domain/templates/enterprise/template-context";

/**
 * Resolves campaign {{variables}} through the shared template catalog
 * (domain/templates), so campaigns, WhatsApp and Gmail accept the same keys.
 * Campaigns are sent unattended, so a variable without a value becomes "".
 */
export class VariableResolverService {
  resolve(template: string, recipient: EmailCampaignRecipient, trackingBaseUrl?: string, sendId?: string): string {
    const custom = recipient.customVars;
    const unsubscribeUrl = trackingBaseUrl && sendId
      ? `${trackingBaseUrl}/email-campaigns/tracking/unsubscribe/${sendId}`
      : "";

    const ctx: TemplateContext = {
      recipient: { name: recipient.name, email: recipient.email, role: recipient.role },
      company: { name: recipient.company, segment: custom.setor ?? custom.segment },
      sender: {},
      links: { unsubscribe: unsubscribeUrl },
      now: new Date(),
      custom,
    };

    let result = renderTemplate(template, ctx, { onMissing: "empty" }).text;

    if (trackingBaseUrl && sendId) {
      result = this.rewriteLinks(result, trackingBaseUrl, sendId);
    }

    return result;
  }

  private rewriteLinks(html: string, baseUrl: string, sendId: string): string {
    return html.replace(
      /href="(https?:\/\/[^"]+)"/g,
      (_, url: string) => `href="${baseUrl}/email-campaigns/tracking/click/${sendId}?url=${encodeURIComponent(url)}"`,
    );
  }

  injectTrackingPixel(html: string, baseUrl: string, sendId: string): string {
    const pixel = `<img src="${baseUrl}/email-campaigns/tracking/open/${sendId}" width="1" height="1" style="display:none" alt="" />`;
    return html.includes("</body>") ? html.replace("</body>", `${pixel}</body>`) : html + pixel;
  }
}

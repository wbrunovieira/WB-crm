import { Injectable } from "@nestjs/common";
import { left, right, type Either } from "@/core/either";
import { TemplateContextRepository } from "../repositories/template-context.repository";
import type { TemplateChannel, TemplateContext, TemplateEntityRef } from "../../enterprise/template-context";
import { TEMPLATE_VARIABLES, isAvailableIn, sampleContext } from "../../enterprise/template-variables.catalog";
import { renderTemplate, type RenderResult } from "../../enterprise/template-renderer";
import { validateTemplateText, type TemplateValidationResult } from "../../enterprise/template-validation";

export class TemplateEntityNotFoundError extends Error {
  name = "TemplateEntityNotFoundError";
}

export interface TemplateVariableInfo {
  key: string;
  placeholder: string;
  aliases: string[];
  label: string;
  description: string;
  group: string;
  example: string;
  channels: TemplateChannel[] | "all";
}

@Injectable()
export class ListTemplateVariablesUseCase {
  execute(channel?: TemplateChannel): Either<never, { variables: TemplateVariableInfo[] }> {
    const variables = TEMPLATE_VARIABLES.filter((v) => !channel || isAvailableIn(v, channel)).map((v) => ({
      key: v.key,
      placeholder: `{{${v.key}}}`,
      aliases: v.aliases ?? [],
      label: v.label,
      description: v.description,
      group: v.group,
      example: v.example,
      channels: v.channels ?? ("all" as const),
    }));
    return right({ variables });
  }
}

export interface RenderTemplateInput {
  texts: string[];
  /** Record to read values from. Omit to render with sender/date only. */
  entity?: TemplateEntityRef;
  /** Render against the catalog examples (admin preview). Ignores `entity`. */
  sample?: boolean;
  /** Values used when the record does not provide one (e.g. compose "to" address). */
  fallback?: Record<string, string | null | undefined>;
  /** Values that win over everything (e.g. the actual "to" address for {{email}}). */
  overrides?: Record<string, string>;
  /** Person actually being addressed when the caller knows better than the record (e.g. replying to an inbound e-mail). */
  recipientName?: string;
  /** Restrict to the channel's variables (others are reported as unknown). */
  channel?: TemplateChannel;
  /** "html": escape substituted values (HTML e-mail bodies). */
  format?: "text" | "html";
  requesterId: string;
  requesterRole: string;
  now?: Date;
}

export interface RenderTemplateOutput {
  results: RenderResult[];
}

@Injectable()
export class RenderTemplateUseCase {
  constructor(private readonly contexts: TemplateContextRepository) {}

  async execute(input: RenderTemplateInput): Promise<Either<TemplateEntityNotFoundError, RenderTemplateOutput>> {
    const now = input.now ?? new Date();
    let ctx: TemplateContext;

    if (input.sample) {
      ctx = sampleContext(now);
    } else {
      const sender = await this.contexts.loadSender(input.requesterId);
      ctx = { recipient: {}, company: {}, sender, now };
      if (input.entity) {
        const data = await this.contexts.loadEntity(input.entity, input.requesterId, input.requesterRole);
        if (!data) return left(new TemplateEntityNotFoundError("Registro não encontrado"));
        ctx = { ...ctx, ...data };
      }
    }

    if (input.recipientName?.trim()) ctx = { ...ctx, recipient: { ...ctx.recipient, name: input.recipientName.trim() } };
    if (input.overrides) ctx = { ...ctx, custom: { ...ctx.custom, ...input.overrides } };

    const results = input.texts.map((t) =>
      renderTemplate(t, ctx, { fallback: input.fallback, channel: input.channel, escapeHtml: input.format === "html" }),
    );
    return right({ results });
  }
}

@Injectable()
export class ValidateTemplateUseCase {
  execute(texts: string[], channel: TemplateChannel): Either<never, TemplateValidationResult> {
    const merged = texts.map((t) => validateTemplateText(t, channel));
    const result: TemplateValidationResult = {
      unknownKeys: [...new Set(merged.flatMap((r) => r.unknownKeys))],
      bracketPlaceholders: merged.flatMap((r) => r.bracketPlaceholders),
      valid: merged.every((r) => r.valid),
    };
    return right(result);
  }
}

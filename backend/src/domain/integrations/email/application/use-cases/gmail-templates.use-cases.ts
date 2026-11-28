import { Injectable } from "@nestjs/common";
import { Either, left, right } from "@/core/either";
import { GmailTemplatesRepository, GmailTemplateRecord } from "../repositories/gmail-templates.repository";
import { validateTemplateText, formatValidationErrors } from "@/domain/templates/enterprise/template-validation";

export class InvalidGmailTemplateError extends Error { name = "InvalidGmailTemplateError"; }

/** Rejects "[Cidade]"-style placeholders and unknown {{keys}} in subject/body. */
function checkTexts(...texts: (string | undefined)[]): InvalidGmailTemplateError | null {
  for (const text of texts) {
    if (text === undefined) continue;
    const result = validateTemplateText(text, "email");
    if (!result.valid) return new InvalidGmailTemplateError(formatValidationErrors(result));
  }
  return null;
}

@Injectable()
export class GetGmailTemplatesUseCase {
  constructor(private readonly repo: GmailTemplatesRepository) {}

  async execute(onlyActive = false): Promise<Either<never, { templates: GmailTemplateRecord[] }>> {
    const templates = await this.repo.findAll(onlyActive);
    return right({ templates });
  }
}

@Injectable()
export class CreateGmailTemplateUseCase {
  constructor(private readonly repo: GmailTemplatesRepository) {}

  async execute(input: { name: string; subject: string; body: string; category?: string }): Promise<Either<InvalidGmailTemplateError, { template: GmailTemplateRecord }>> {
    const invalid = checkTexts(input.subject, input.body);
    if (invalid) return left(invalid);
    const template = await this.repo.create(input);
    return right({ template });
  }
}

@Injectable()
export class UpdateGmailTemplateUseCase {
  constructor(private readonly repo: GmailTemplatesRepository) {}

  async execute(input: { id: string; name?: string; subject?: string; body?: string; category?: string; active?: boolean }): Promise<Either<InvalidGmailTemplateError, { template: GmailTemplateRecord }>> {
    const invalid = checkTexts(input.subject, input.body);
    if (invalid) return left(invalid);
    const { id, ...data } = input;
    const template = await this.repo.update(id, data);
    return right({ template });
  }
}

@Injectable()
export class DeleteGmailTemplateUseCase {
  constructor(private readonly repo: GmailTemplatesRepository) {}

  async execute(id: string): Promise<Either<never, void>> {
    await this.repo.delete(id);
    return right(undefined);
  }
}

import { Injectable } from "@nestjs/common";
import { LeadsRepository } from "../repositories/leads.repository";

/**
 * Options for the "Segmento" filter on the leads list. `segment` is free text (typed by hand,
 * by import or by the research agent), so the raw distinct values are cleaned here: trimmed,
 * case variants merged ("Academia" / "academia "), sorted the pt-BR way.
 */
@Injectable()
export class GetLeadSegmentsUseCase {
  constructor(private readonly leads: LeadsRepository) {}

  async execute(requesterId: string, requesterRole: string): Promise<string[]> {
    const raw = await this.leads.findDistinctSegments(requesterId, requesterRole);
    const byKey = new Map<string, string>();
    for (const value of raw) {
      const trimmed = value.trim();
      if (!trimmed) continue;
      const key = trimmed.toLocaleLowerCase("pt-BR");
      if (!byKey.has(key)) byKey.set(key, trimmed);
    }
    return [...byKey.values()].sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }));
  }
}

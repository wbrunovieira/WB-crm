import { Injectable } from "@nestjs/common";
import { left, right, type Either } from "@/core/either";
import { spDayStart, eachDayKey } from "@/core/date/sao-paulo-day";
import { ProductivityRepository } from "../repositories/productivity.repository";
import { buildProductivityReport, entityKey, type EntityRef, type ProductivityReport } from "../../enterprise/productivity-report";

export const MAX_RANGE_DAYS = 92;
/** How far back to look for my message that a client is replying to. */
const REPLY_LOOKBACK_DAYS = 30;

export interface GetProductivityInput {
  from: string;
  to: string;
  requesterId: string;
  requesterRole: string;
  /** Admin only: another user's numbers. */
  ownerId?: string;
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
const isDayKey = (v: string) => DAY_KEY.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));

@Injectable()
export class GetProductivityUseCase {
  constructor(private readonly repo: ProductivityRepository) {}

  async execute(input: GetProductivityInput): Promise<Either<Error, ProductivityReport>> {
    if (!isDayKey(input.from) || !isDayKey(input.to)) return left(new Error("Período inválido: use from e to no formato YYYY-MM-DD"));
    if (input.from > input.to) return left(new Error("Período inválido: from depois de to"));
    if (eachDayKey(input.from, input.to).length > MAX_RANGE_DAYS) {
      return left(new Error(`Período inválido: máximo de ${MAX_RANGE_DAYS} dias`));
    }
    const ownerId = input.requesterRole === "admin" && input.ownerId ? input.ownerId : input.requesterId;

    const start = spDayStart(input.from);
    const end = new Date(spDayStart(input.to).getTime() + 86_400_000);
    const lookback = new Date(start.getTime() - REPLY_LOOKBACK_DAYS * 86_400_000);

    const [activities, messages] = await Promise.all([
      this.repo.findActivities(ownerId, start, end),
      this.repo.findMessages(ownerId, lookback, end),
    ]);

    const entities = new Map<string, EntityRef>();
    for (const item of [...activities, ...messages]) {
      if (item.entity) entities.set(entityKey(item.entity), item.entity);
    }
    const contactedBefore = new Set(await this.repo.findContactedBefore(ownerId, [...entities.values()], start));

    return right(buildProductivityReport({ from: input.from, to: input.to, activities, messages, contactedBefore }));
  }
}

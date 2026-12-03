import type { EntityRef, ProductivityActivity, ProductivityMessage } from "../../enterprise/productivity-report";

export abstract class ProductivityRepository {
  /** The owner's activities done, failed/skipped aside, or created within [start, end). */
  abstract findActivities(ownerId: string, start: Date, end: Date): Promise<ProductivityActivity[]>;
  abstract findMessages(ownerId: string, start: Date, end: Date): Promise<ProductivityMessage[]>;
  /** `entityKey`s, among `entities`, that the owner had already contacted before `before`. */
  abstract findContactedBefore(ownerId: string, entities: EntityRef[], before: Date): Promise<string[]>;
}

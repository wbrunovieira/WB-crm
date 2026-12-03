import { describe, it, expect, vi } from "vitest";
import { GetProductivityUseCase } from "@/domain/productivity/application/use-cases/get-productivity.use-case";
import { ProductivityRepository } from "@/domain/productivity/application/repositories/productivity.repository";

class FakeRepo extends ProductivityRepository {
  findActivities = vi.fn().mockResolvedValue([]);
  findMessages = vi.fn().mockResolvedValue([]);
  findContactedBefore = vi.fn().mockResolvedValue([]);
}
const input = { from: "2026-12-01", to: "2026-12-02", requesterId: "u1", requesterRole: "sdr" };

describe("GetProductivityUseCase", () => {
  it("consulta o período em horário de São Paulo", async () => {
    const repo = new FakeRepo();
    await new GetProductivityUseCase(repo).execute(input);
    expect(repo.findActivities).toHaveBeenCalledWith("u1", new Date("2026-12-01T03:00:00Z"), new Date("2026-12-03T03:00:00Z"));
  });

  it("só admin vê os números de outro usuário", async () => {
    const repo = new FakeRepo();
    const sut = new GetProductivityUseCase(repo);
    await sut.execute({ ...input, ownerId: "outro" });
    expect(repo.findActivities.mock.calls[0][0]).toBe("u1");
    await sut.execute({ ...input, ownerId: "outro", requesterRole: "admin" });
    expect(repo.findActivities.mock.calls[1][0]).toBe("outro");
  });

  it.each([["", "2026-12-02"], ["2026-12-03", "2026-12-02"], ["2026-01-01", "2026-12-02"], ["abc", "def"]])(
    "recusa período inválido (%s a %s)",
    async (from, to) => {
      const r = await new GetProductivityUseCase(new FakeRepo()).execute({ ...input, from, to });
      expect(r.isLeft()).toBe(true);
    },
  );
});

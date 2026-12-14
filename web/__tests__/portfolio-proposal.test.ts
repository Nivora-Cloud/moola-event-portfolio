import { describe, expect, it } from "vitest";
import { normalizeProposalItem, proposalTotal, toPublicItems } from "@/lib/proposal-items";
import { toLocalInput } from "@/lib/appointment-time";
describe("event domain samples", () => {
  it("recomputes the amount and excludes private fields", () => {
    const item = normalizeProposalItem({ description: "Sample service", unit_price: 25, qty: 3, amount: 999, internal_cost: 15 })!;
    expect(proposalTotal([item])).toBe(75);
    expect(toPublicItems([item])[0]).not.toHaveProperty("internal_cost");
    expect(toPublicItems([item])[0]).not.toHaveProperty("id");
  });
  it("formats a UTC instant in a selected timezone", () => {
    expect(toLocalInput("2031-06-10T10:00:00Z","Europe/Istanbul")).toBe("2031-06-10T13:00");
  });
});

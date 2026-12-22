import { describe, expect, it } from "vitest";
import { priceHistory } from "@/web/runeglass/card/history";

const RISING = [10, 20, 30, 40, 50, 80, 100];

describe("priceHistory", () => {
  it("turns weekly percentages into prices ending at today's", () => {
    const week = priceHistory({ now: 20, changes: RISING })!;
    expect(week.points[0]).toEqual({ daysAgo: 7, value: 10 });
    expect(week.points.at(-1)).toEqual({ daysAgo: 0, value: 20 });
    expect(week.points).toHaveLength(8);
    expect(week.change).toBeCloseTo(100);
    expect(week.direction).toBe("up");
  });
  it("says down for a falling price, even one that spiked in between", () => {
    const week = priceHistory({
      now: 5,
      changes: [40, 90, 60, 20, 0, -20, -50],
    })!;
    expect([week.direction, Math.round(week.change)]).toEqual(["down", -50]);
  });
  it("calls a tiny move steady", () => {
    expect(
      priceHistory({ now: 1, changes: [5, 9, 3, 0, 0, 0, 1] })!.direction,
    ).toBe("steady");
  });
  it("counts in a currency that moved as well", () => {
    // Both doubled against divines, so the price in that currency never changed.
    const week = priceHistory(
      { now: 4, changes: RISING },
      { now: 2, changes: RISING },
    )!;
    expect(week.points.every((p) => Math.abs(p.value - 2) < 1e-9)).toBe(true);
    expect(week.direction).toBe("steady");
  });
  it("starts at the first known day of a new item", () => {
    const week = priceHistory({
      now: 3,
      changes: [null, null, null, null, 0, 20, 50],
    })!;
    expect(week.points.map((p) => p.daysAgo)).toEqual([2, 1, 0]);
    expect(week.change).toBeCloseTo(50);
  });
  it("shows nothing without enough prices", () => {
    expect(priceHistory({ now: 3, changes: [] })).toBeNull();
    expect(
      priceHistory({
        now: 3,
        changes: [null, null, null, null, null, null, 0],
      }),
    ).toBeNull();
    expect(
      priceHistory({ now: 3, changes: [0, 0, 0, 0, 0, 0, null] }),
    ).toBeNull();
    expect(
      priceHistory({ now: 3, changes: RISING }, { now: 1, changes: [] }),
    ).toBeNull();
  });
  it("prices the divine itself by what the other currency lost", () => {
    const week = priceHistory(
      { now: 1, changes: [0, 0, 0, 0, 0, 0, 0] },
      { now: 1 / 300, changes: [0, 0, 0, 0, 0, 0, -50] },
    )!;
    expect(week.points.at(-1)!.value).toBeCloseTo(300);
    expect(week.change).toBeCloseTo(100);
  });
});

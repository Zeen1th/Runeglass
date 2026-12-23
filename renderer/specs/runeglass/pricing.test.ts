import { describe, expect, it } from "vitest";
import {
  estimateUnique,
  formatEach,
  formatValue,
  priceReward,
  rankBest,
} from "@/web/runeglass/pricing";
import type {
  MarketSnapshot,
  PricedReward,
  UniqueListing,
} from "@/web/runeglass/types";

const listing = (
  name: string,
  value: number,
  listings: number,
  extra: Partial<UniqueListing> = {},
): UniqueListing => ({
  name,
  category: "[Spear]",
  value,
  listings,
  corrupted: false,
  ...extra,
});
const snapshot = (over: Partial<MarketSnapshot> = {}): MarketSnapshot => ({
  league: "L",
  fetchedAt: 0,
  exaltedPerDivine: 300,
  chaosPerDivine: 30,
  prices: { "Chaos Orb": 1 / 30, "Divine Orb": 1 },
  uniques: [],
  ...over,
});

describe("estimateUnique", () => {
  it("weighs common uniques more", () => {
    const uniques = [
      listing("Common", 0.01, 900),
      listing("Middling", 1, 50),
      listing("Rare", 9, 40),
    ];
    expect(estimateUnique("Spear", uniques)).toEqual({
      typical: { name: "Common", value: 0.01 },
      best: { name: "Rare", value: 9 },
    });
  });

  it("ignores corrupted copies and uses the cheapest version", () => {
    const uniques = [
      listing("A", 2, 20),
      listing("A", 1, 20),
      listing("A", 0.1, 500, { corrupted: true }),
    ];
    expect(estimateUnique("Spear", uniques)).toEqual({
      typical: { name: "A", value: 1 },
      best: { name: "A", value: 1 },
    });
  });

  it("needs ten listings before calling something the best", () => {
    const uniques = [listing("A", 1, 100), listing("Mispriced", 500, 9)];
    expect(estimateUnique("Spear", uniques)).toEqual({
      typical: { name: "A", value: 1 },
      best: { name: "A", value: 1 },
    });
    expect(estimateUnique("Spear", [listing("A", 1, 3)])).toEqual({
      typical: { name: "A", value: 1 },
      best: null,
    });
  });

  it("only counts the right kind of item", () => {
    const uniques = [
      listing("One", 1, 50, { category: "[Sword|One Hand Sword]" }),
      listing("Two", 2, 60, { category: "[Sword|Two Hand Sword]" }),
      listing("Staff", 5, 50, { category: "[Quarterstaff]" }),
    ];
    expect(estimateUnique("Sword", uniques)).toEqual({
      typical: { name: "Two", value: 2 },
      best: { name: "Two", value: 2 },
    });
    expect(estimateUnique("Staff", uniques)).toBeNull();
    expect(estimateUnique("Nonsense", uniques)).toBeNull();
  });
});

describe("priceReward", () => {
  it("multiplies by the quantity", () => {
    expect(
      priceReward({ kind: "item", name: "Divine Orb", quantity: 10 }, snapshot()),
    ).toEqual({ state: "exact", name: "Divine Orb", value: 10 });
  });

  it("separates no price from not readable", () => {
    const s = snapshot();
    expect(priceReward({ kind: "unpriced", name: "Skyfall" }, s).state).toBe("no-price");
    expect(
      priceReward({ kind: "item", name: "Unlisted", quantity: 1 }, s).state,
    ).toBe("no-price");
    expect(priceReward({ kind: "unique", group: "Spear" }, s).state).toBe("no-price");
    expect(
      priceReward({ kind: "item", name: "Divine Orb", quantity: null }, s).state,
    ).toBe("unreadable");
    expect(priceReward({ kind: "unknown", text: "x" }, s).state).toBe("unreadable");
  });

  it("is not fooled by names every object has", () => {
    expect(
      priceReward({ kind: "item", name: "constructor", quantity: 1 }, snapshot()).state,
    ).toBe("no-price");
  });
});

describe("rankBest", () => {
  const exact = (value: number): PricedReward => ({
    state: "exact",
    name: "x",
    value,
  });
  const estimate = (value: number, best: number): PricedReward => ({
    state: "estimate",
    name: "x",
    value,
    best: { name: "y", value: best },
  });

  it("ranks by typical value, never by the best case", () => {
    expect(rankBest([estimate(0.1, 999), exact(2), exact(1)])).toBe(1);
  });

  it("needs two prices to compare", () => {
    expect(rankBest([exact(2), { state: "no-price" }, { state: "unreadable" }])).toBeNull();
    expect(rankBest([])).toBeNull();
  });
});

describe("formatValue", () => {
  it("uses the chosen currency and switches to divines like EE2", () => {
    const s = snapshot();
    expect(formatValue(8 / 300, s, "exalted")).toEqual({ amount: "8", currency: "exalted" });
    expect(formatValue(8 / 30, s, "chaos")).toEqual({ amount: "8", currency: "chaos" });
    expect(formatValue(7, s, "exalted")).toEqual({ amount: "7", currency: "div" });
    expect(formatValue(1.02, s, "exalted")).toEqual({ amount: "1", currency: "div" });
  });

  it("does not round a small value to nothing", () => {
    expect(formatValue(0.01 / 300, snapshot(), "exalted").amount).toBe("<0.1");
  });
});

describe("formatEach", () => {
  it.each([
    [0.001, "<0.01"],
    [0.012, "0.01"],
    [0.285, "0.28"],
    [0.4, "0.4"],
    [5.74, "5.7"],
    [27.34, "27.3"],
    [140.4, "140"],
  ])("shows one item worth %d chaos as %s", (chaos, amount) => {
    const shown = formatEach(chaos / 300, { exaltedPerDivine: 300, chaosPerDivine: 300 }, "chaos");
    // EE2 puts thin spaces around the point.
    expect(shown.amount.replace(/\s/g, "")).toBe(amount);
    expect(shown.currency).toBe("chaos");
  });

  it("switches to divines like the total does", () => {
    expect(formatEach(1.02, snapshot(), "exalted")).toEqual({ amount: "1", currency: "div" });
    expect(formatEach(12.34, snapshot(), "exalted")).toEqual({ amount: "12.3", currency: "div" });
  });
});

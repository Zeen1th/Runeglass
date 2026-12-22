import { describe, expect, it } from "vitest";
import { estimateOffers, summarize, waitTime } from "@/web/runeglass/card/offers";

const offers = (...values: number[]) => values.map((divines) => ({ divines }));

describe("estimateOffers", () => {
  it("takes the middle of the ten cheapest", () => {
    expect(
      estimateOffers(offers(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 500, 900)),
    ).toEqual({ value: 5.5, few: false });
  });
  it("is not moved by one bait price", () => {
    expect(estimateOffers(offers(0.001, 2, 2.1, 2.2, 2.3))!.value).toBe(2.1);
  });
  it("sorts first and says when there is little to go on", () => {
    expect(estimateOffers(offers(4, 2))).toEqual({ value: 3, few: true });
  });
  it("has no answer without offers", () => {
    expect(estimateOffers([])).toBeNull();
  });
});

describe("summarize", () => {
  const base = {
    market: null,
    offers: null,
    count: 1,
    searching: false,
    needsStats: false,
    edited: false,
    pricesLoading: false,
  };
  it("prices a whole stack from the market", () => {
    expect(summarize({ ...base, market: 0.5, count: 14 })).toEqual({
      state: "priced",
      each: 0.5,
      total: 7,
      estimate: false,
      few: false,
    });
  });
  it("estimates from offers when there is no market price", () => {
    expect(summarize({ ...base, offers: offers(1, 2, 3) })).toMatchObject({
      state: "priced",
      total: 2,
      estimate: true,
    });
  });
  it("asks for stats instead of pricing a rare by its type alone", () => {
    expect(summarize({ ...base, needsStats: true }).state).toBe("choose-stats");
  });
  it("drops the price as soon as the filters change", () => {
    const edited = { ...base, market: 0.5, edited: true };
    expect(summarize(edited).state).toBe("changed");
    expect(summarize({ ...edited, searching: true }).state).toBe("loading");
    expect(
      summarize({ ...edited, searching: true, offers: offers(3) }),
    ).toMatchObject({ state: "priced", total: 3 });
  });
  it("tells waiting from nothing for sale", () => {
    expect(summarize({ ...base, searching: true }).state).toBe("loading");
    expect(summarize({ ...base, pricesLoading: true }).state).toBe("loading");
    expect(summarize({ ...base, searching: true, offers: [] }).state).toBe("none");
  });
});

describe("waitTime", () => {
  it("reads how long the trade site limit lasts", () => {
    expect(waitTime("Retry after 12 seconds")).toBe(12);
    expect(waitTime("Forbidden")).toBeNull();
    expect(waitTime(null)).toBeNull();
  });
});

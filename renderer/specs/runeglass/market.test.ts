import { describe, expect, it, vi } from "vitest";
import { fetchMarket, parseSavedMarket } from "@/web/runeglass/market";

const feed = JSON.stringify({
  core: { rates: { exalted: 300, chaos: 30 }, primary: "divine" },
  itemOverviews: [
    { type: "Runes", lines: [{ name: "Adept Rune", primaryValue: 0.03 }] },
    { type: "UniqueWeapons", lines: [{ name: "Mjölner", primaryValue: 1 }] },
  ],
});
const unique = {
  name: "Splinter of Lorrata",
  category: "[Spear]",
  primaryValue: 3,
  listingCount: 12,
  corrupted: false,
};
const ninja = (over: Record<string, unknown> = {}) =>
  vi.fn(async (url: string) => {
    for (const [part, answer] of Object.entries(over)) {
      if (url.includes(part)) {
        if (answer instanceof Error) throw answer;
        return answer;
      }
    }
    if (url.includes("/stash/")) {
      return { lines: url.includes("UniqueWeapons") ? [unique] : [] };
    }
    return {
      core: { rates: { exalted: 200, chaos: 20 } },
      items: [{ id: "a", name: "Chaos Orb" }],
      lines: url.includes("Currency") ? [{ id: "a", primaryValue: 0.05 }] : [],
    };
  });

describe("fetchMarket", () => {
  it("combines the feed with unique listings", async () => {
    const get = ninja();
    const m = await fetchMarket("My League", feed, get, null, 5);
    expect(m).toMatchObject({
      league: "My League",
      fetchedAt: 5,
      exaltedPerDivine: 300,
      chaosPerDivine: 30,
      prices: { "Adept Rune": 0.03, "Divine Orb": 1 },
    });
    expect(m.prices).not.toHaveProperty("Mjölner");
    expect(m.uniques).toEqual([
      { name: "Splinter of Lorrata", category: "[Spear]", value: 3, listings: 12, corrupted: false },
    ]);
    expect(get).toHaveBeenCalledTimes(3);
    expect(get.mock.calls[0][0]).toContain("league=My%20League");
  });

  it.each([[null], ["not json"], ["{}"]])("asks poe.ninja when the feed is %j", async (blob) => {
    const m = await fetchMarket("L", blob, ninja(), null, 5);
    expect(m.prices["Chaos Orb"]).toBe(0.05);
    expect(m.exaltedPerDivine).toBe(200);
  });

  it("keeps earlier unique prices of the same league when they cannot be refreshed", async () => {
    const before = await fetchMarket("L", feed, ninja(), null, 1);
    const down = ninja({ "/stash/": new Error("offline") });
    expect((await fetchMarket("L", feed, down, before, 5)).uniques).toHaveLength(1);
    expect((await fetchMarket("Other", feed, down, before, 5)).uniques).toHaveLength(0);
  });

  it("fails when there is nothing to go on", async () => {
    const down = ninja({ "poe.ninja": new Error("offline") });
    await expect(fetchMarket("L", null, down, null, 5)).rejects.toThrow();
  });
});

describe("parseSavedMarket", () => {
  it("only accepts a complete snapshot of the current league", async () => {
    const saved = JSON.stringify(await fetchMarket("L", feed, ninja(), null, 1));
    expect(parseSavedMarket(saved, "L")?.fetchedAt).toBe(1);
    expect(parseSavedMarket(saved, "Other")).toBeNull();
    expect(parseSavedMarket("{broken", "L")).toBeNull();
    expect(parseSavedMarket('{"league":"L"}', "L")).toBeNull();
    expect(parseSavedMarket(null, "L")).toBeNull();
  });
});

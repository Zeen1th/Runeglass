import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { createFilters } from "@/web/price-check/filters/create-item-filters";
import { openReward, rowItem } from "@/web/runeglass/row-item";
import type { MarketSnapshot, Reward } from "@/web/runeglass/types";

const panel = { x: 0, y: 0, w: 1, h: 1 };
const row = (reward: Reward, level?: number) => ({ reward, level, panel });
const gem = (name: string, level?: number) =>
  row({ kind: "unpriced", name }, level);
const filters = (item: Parameters<typeof createFilters>[0]) =>
  createFilters(item, {
    league: "Test",
    currency: null,
    listingType: "securable",
    collapseListings: "api",
    activateStockFilter: false,
    exact: false,
    useEn: true,
  });

describe("rowItem", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });

  it("searches like an item copied from the game", () => {
    const copied = parseClipboard(
      "Item Class: Stackable Currency\nRarity: Currency\nOrb of Annulment\n--------\nStack Size: 3/20\n--------\nRemoves a random modifier from an item\n",
    )._unsafeUnwrap();
    const read = rowItem(
      row({ kind: "item", name: "Orb of Annulment", quantity: 3 }),
    )!;
    expect(read.info).toEqual(copied.info);
    expect(read.category).toBe(copied.category);
    expect(filters(read)).toEqual(filters(copied));
  });

  it("asks for a skill gem of the level in the row", () => {
    expect(filters(rowItem(gem("Frostflame Nova", 20))!)).toMatchObject({
      searchExact: { baseType: "Frostflame Nova" },
      gemLevel: { value: 20, disabled: false },
      corrupted: { value: false },
    });
  });

  it("asks for any level when the row says none", () => {
    const search = filters(rowItem(gem("Concussive Runes"))!);
    expect(search.searchExact.baseType).toBe("Concussive Runes");
    expect(search.gemLevel).toBeUndefined();
  });

  it("finds uncut gems by the level in their name", () => {
    const name = "Uncut Skill Gem (Level 19)";
    const item = rowItem(row({ kind: "item", name, quantity: 1 }))!;
    expect(item.info.tradeTag).toBe("uncut-skill-gem-19");
    expect(filters(item).gemLevel).toBeUndefined();
  });

  it("has no single item for the rest", () => {
    expect(rowItem(row({ kind: "unique", group: "Sword" }))).toBeNull();
    expect(rowItem(gem("Verisium Pile"))).toBeNull();
  });
});

describe("openReward", () => {
  const market: MarketSnapshot = {
    league: "Test",
    fetchedAt: 0,
    exaltedPerDivine: 300,
    chaosPerDivine: 30,
    prices: { "Brand New Orb": 0.5 },
    uniques: [
      { name: "Common", category: "[One Hand Sword]", value: 0.1, listings: 90, corrupted: false, icon: "a" },
      { name: "Dear", category: "[One Hand Sword]", value: 9, listings: 12, corrupted: false, icon: "b" },
    ],
  };

  it("shows what a random unique usually is and the best it can be", () => {
    expect(openReward(row({ kind: "unique", group: "Sword" }), market)).toEqual({
      name: "Unique Sword",
      typical: { name: "Common", value: 0.1, icon: "a" },
      best: { name: "Dear", value: 9, icon: "b" },
    });
  });

  it("prices items only the market knows", () => {
    const reward: Reward = { kind: "item", name: "Brand New Orb", quantity: 4 };
    expect(openReward(row(reward), market).known).toEqual({ each: 0.5, count: 4 });
    expect(openReward(row(reward), null)).toEqual({ name: "Brand New Orb" });
  });
});

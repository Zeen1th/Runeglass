import { beforeEach, describe, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { createPresets } from "@/web/price-check/filters/create-presets";
import { createTradeRequest } from "@/web/price-check/trade/pathofexile-trade";
import * as items from "../Parser/items";

function check(
  name: keyof typeof items,
  opts: { anySource?: boolean; realStats?: boolean } = {},
) {
  const item = parseClipboard(
    (items[name] as { rawText: string }).rawText,
  )._unsafeUnwrap();
  const { active, presets } = createPresets(item, {
    league: "Standard",
    currency: null,
    collapseListings: "app",
    listingType: "securable",
    activateStockFilter: false,
    searchStatRange: 10,
    useEn: true,
    defaultAllSelected: false,
    realStats: true,
    ...opts,
  });
  const { filters, stats } = presets.find((p) => p.id === active)!;
  const { query } = createTradeRequest(filters, stats, item);
  return { item, active, presets, filters, stats, query };
}

const row = (stats: ReturnType<typeof check>["stats"], id: string) =>
  stats.find((stat) => stat.tradeId[0] === id)!;

describe("real stats of an item", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    setupTests();
    await init("en");
  });

  it.each([
    "HighDamageRareItem",
    "RareWithImplicit",
    "MagicItem",
    "UniqueItem",
    "ItemAllTheModifierTypes",
  ] as const)("picks every shown stat of %s, no totals", (name) => {
    const { active, stats } = check(name);
    expect(active).toBe("filters.preset_base_item");
    const shown = stats.filter((stat) => !stat.hidden);
    expect(shown.length).toBeGreaterThan(1);
    expect(shown.every((stat) => !stat.disabled)).toBe(true);
    expect(
      stats.some((s) => /^(pseudo|item)\./.test(s.tradeId[0] as string)),
    ).toBe(false);
  });

  it("asks for a minimum only, never above what the item has", () => {
    const { stats } = check("HighDamageRareItem");
    for (const { roll, hidden } of stats) {
      if (hidden || !roll) continue;
      expect(roll.max).toBeUndefined();
      expect(roll.min).toBeLessThanOrEqual(roll.value);
      expect(roll.min).toBeGreaterThanOrEqual(roll.value * 0.89);
    }
  });

  it("asks for a maximum where less is better", () => {
    const { stats } = check("FracturedItem");
    expect(row(stats, "implicit.stat_3398402065").roll).toMatchObject({
      min: undefined,
      max: 50,
    });
  });

  it("adds up equal stats, as the trade site does", () => {
    const { stats } = check("ArmourHighValueRareItem");
    const armour = stats.filter((s) => s.statRef === "# to Armour");
    expect(armour).toHaveLength(1);
    expect(armour[0].tradeId).toEqual(["explicit.stat_3484657501"]);
    expect(armour[0].roll!.value).toBe(70 + 256);
  });

  it("leaves out what a buyer can swap", () => {
    const { stats } = check("ItemAllTheModifierTypes");
    const runes = stats.filter((s) => String(s.tradeId[0]).startsWith("rune."));
    expect(runes).toHaveLength(2);
    expect(runes.every((stat) => stat.hidden && stat.disabled)).toBe(true);
  });

  it("finds a stat wherever it came from until told not to", () => {
    const filters = (anySource: boolean) => {
      const { stats } = check("ArmourHighValueRareItem", { anySource }).query;
      expect(stats).toHaveLength(1);
      return new Map(
        stats[0].filters
          .filter((f) => !f.disabled)
          .map((f) => [f.id as string, f.value!.min as number]),
      );
    };
    const on = filters(true);
    expect(on.get("explicit.stat_3484657501")).toBeGreaterThan(256);
    expect([...on.keys()].every((id) => id.startsWith("explicit."))).toBe(true);

    const off = filters(false);
    expect(off.get("explicit.stat_3484657501")).toBe(
      on.get("explicit.stat_3484657501"),
    );
    const share = off.get("desecrated.stat_3484657501")!;
    expect(share).toBeLessThanOrEqual(256);
    expect(share).toBeGreaterThan(200);
  });

  // The trade site turns down a search with several groups when not logged in.
  it.each([
    "HighDamageRareItem",
    "RareWithImplicit",
    "ItemAllTheModifierTypes",
    "NewExplicitTypeDefinitions",
    "FracturedItem",
  ] as const)("keeps the search for %s simple", (name) => {
    for (const anySource of [true, false]) {
      const { query } = check(name, { anySource });
      expect(query.stats.some((group) => group.type === "count")).toBe(false);
    }
  });

  it("starts with the totals and shows the damage stats they count in", () => {
    const { active, stats, presets } = check("HighDamageRareItem", {
      realStats: false,
    });
    expect(active).toBe("filters.preset_pseudo");
    expect(presets).toHaveLength(2);
    expect(row(stats, "item.physical_dps")).toMatchObject({ disabled: false });
    const damage = row(stats, "explicit.stat_1509134228");
    expect(damage).toMatchObject({ disabled: true, roll: { value: 251 } });
    expect(damage.hidden).toBeUndefined();
    expect(
      stats.filter((s) => s.statRef === damage.statRef && !s.hidden),
    ).toHaveLength(1);
  });

  it("offers fractured items too only when the source does not matter", () => {
    const misc = (anySource: boolean) =>
      check("RareItem", { anySource }).query.filters.misc_filters?.filters;
    expect(misc(true)?.fractured_item).toBeUndefined();
    expect(misc(false)?.fractured_item).toEqual({ option: "false" });
  });

  it("has nothing to switch on items without stats", () => {
    const { presets, filters } = check("UncutSkillGem");
    expect(presets).toHaveLength(1);
    expect(filters.anySource).toBeUndefined();
  });
});

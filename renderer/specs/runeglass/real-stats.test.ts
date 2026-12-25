import { beforeEach, describe, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { createPresets } from "@/web/price-check/filters/create-presets";
import { createTradeRequest } from "@/web/price-check/trade/pathofexile-trade";
import { anySourceIds } from "@/web/runeglass/stats/real-stats";
import * as items from "../Parser/items";

function check(name: keyof typeof items, opts: { anySource?: boolean } = {}) {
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

  it("keeps equal stats from different sources apart, each with its own value", () => {
    const { stats } = check("ArmourHighValueRareItem");
    expect(row(stats, "explicit.stat_3484657501").roll!.value).toBe(70);
    expect(row(stats, "desecrated.stat_3484657501").roll!.value).toBe(256);
  });

  it("leaves out what a buyer can swap", () => {
    const { stats } = check("ItemAllTheModifierTypes");
    const runes = stats.filter((s) => String(s.tradeId[0]).startsWith("rune."));
    expect(runes).toHaveLength(2);
    expect(runes.every((stat) => stat.hidden && stat.disabled)).toBe(true);
  });

  it("finds a stat wherever it came from until told not to", () => {
    const on = check("HighDamageRareItem");
    const group = on.query.stats.find((g) =>
      g.filters.some((f) => f.id === "fractured.stat_210067635"),
    )!;
    expect(group).toMatchObject({ type: "count", value: { min: 1 } });
    expect(group.filters.map((f) => f.id).sort()).toEqual(
      ["crafted", "desecrated", "explicit", "fractured"].map(
        (type) => `${type}.stat_210067635`,
      ),
    );
    expect(group.filters.every((f) => f.value!.min === 23)).toBe(true);

    const off = check("HighDamageRareItem", { anySource: false });
    const ids = off.query.stats
      .filter((g) => g.type === "and")
      .flatMap((g) => g.filters.map((f) => f.id));
    expect(ids).toContain("fractured.stat_210067635");
    expect(ids).not.toContain("explicit.stat_210067635");
    expect(off.query.stats.some((g) => g.type === "count")).toBe(false);
  });

  it("can shorten a search that is too complex, still finding this item", () => {
    const { stats } = check("HighDamageRareItem");
    expect(anySourceIds(row(stats, "fractured.stat_210067635"), true)).toEqual([
      "fractured.stat_210067635",
      "explicit.stat_210067635",
    ]);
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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { createPresets } from "@/web/price-check/filters/create-presets";
import { initUiModFilters } from "@/web/price-check/filters/create-stat-filters";
import { createTradeRequest } from "@/web/price-check/trade/pathofexile-trade";
import * as items from "../Parser/items";

const opts = {
  league: "Standard",
  currency: null,
  collapseListings: "app",
  listingType: "securable",
  activateStockFilter: false,
  searchStatRange: 10,
  useEn: true,
  defaultAllSelected: false,
} as const;

const parse = (name: keyof typeof items) =>
  parseClipboard((items[name] as { rawText: string }).rawText)._unsafeUnwrap();

const RARES = [
  "RareItem",
  "RareWithImplicit",
  "HighDamageRareItem",
  "ArmourHighValueRareItem",
  "ItemAllTheModifierTypes",
  "FracturedItem",
  "MagicItem",
  "UniqueItem",
] as const;

describe("stats shown beside the totals", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    setupTests();
    await init("en");
  });

  it.each(RARES)("leave the search for %s as it was", (name) => {
    const item = parse(name);
    const { active, presets } = createPresets(item, opts);
    expect(active).toBe("filters.preset_pseudo");
    const { filters, stats } = presets.find((p) => p.id === active)!;

    const enabled = (rows: typeof stats) => {
      const { query } = createTradeRequest(filters, rows, item);
      return query.stats.map((group) => ({
        ...group,
        filters: group.filters.filter((f) => !f.disabled),
      }));
    };
    const original = initUiModFilters(item, opts);
    expect(enabled(stats)).toEqual(enabled(original));
  });

  it("list an affix from two places once, unticked, with its parts", () => {
    const { stats } = createPresets(parse("ArmourHighValueRareItem"), opts)
      .presets[0];
    const armour = stats.filter(
      (s) => s.statRef === "# to Armour" && !s.hidden,
    );
    expect(armour).toHaveLength(1);
    expect(armour[0]).toMatchObject({
      disabled: true,
      tradeId: ["explicit.stat_3484657501"],
      roll: { value: 70 + 256 },
    });
    expect(
      armour[0].sources.map(({ modifier: { info }, contributes }) => [
        contributes!.value,
        info.type,
        info.generation,
      ]),
    ).toEqual([
      [70, "explicit", "prefix"],
      [256, "desecrated", "prefix"],
    ]);
  });

  it("show the damage affixes of a weapon", () => {
    const { stats } = createPresets(parse("HighDamageRareItem"), opts)
      .presets[0];
    const damage = stats.filter(
      (s) => s.tradeId[0] === "explicit.stat_1509134228" && !s.hidden,
    );
    expect(damage).toHaveLength(1);
    expect(damage[0]).toMatchObject({ disabled: true, roll: { value: 251 } });
  });
});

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

const DARKNESS_ENTHRONED = `Item Class: Belts
Rarity: Unique
Darkness Enthroned
Fine Belt
--------
Requires: Level 62
--------
Sockets: S S 
--------
Item Level: 80
--------
{ Implicit Modifier — Flask }
Flasks gain 0.28(0.2-0.33) charges per Second
{ Implicit Modifier — Charm }
Has 2(1-3) Charm Slots
--------
{ Unique Modifier }
100% increased effect of Socketed Augment Items
{ Unique Modifier }
This item gains bonuses from Socketed Items as though it was Gloves
`;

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

  it("keep a rolled and a desecrated affix apart, unticked", () => {
    const { stats } = createPresets(parse("ArmourHighValueRareItem"), opts)
      .presets[0];
    const armour = stats.filter(
      (s) => s.statRef === "# to Armour" && !s.hidden,
    );
    expect(armour.map((s) => [s.tradeId, s.roll!.value, s.disabled])).toEqual([
      [["explicit.stat_3484657501"], 70, true],
      [["desecrated.stat_3484657501"], 256, true],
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

  it("ticks what makes one copy of a unique dearer than another", () => {
    const item = parseClipboard(DARKNESS_ENTHRONED)._unsafeUnwrap();
    const { filters, stats } = createPresets(item, opts).presets[0];
    const { query } = createTradeRequest(filters, stats, item);
    expect(
      query.stats[0].filters
        .filter((f) => !f.disabled)
        .map((f) => [f.id, f.value?.min]),
    ).toEqual([
      ["explicit.stat_2081918629", 100],
      ["explicit.stat_1856590738", undefined],
    ]);
  });
});

import { CATALYST_TYPES } from "@/assets/data";
import { ItemCategory, ItemRarity, type ParsedItem } from "@/parser";
import type { ParsedModifier } from "@/parser/advanced-mod-desc";
import {
  EXPLICIT_MOD_TYPES,
  INTERNAL_AUGMENT_TYPES,
  ModifierType,
  type StatCalculated,
} from "@/parser/modifiers";
import { QUALITY_STATS } from "@/parser/calc-q20";
import {
  applyCrossbowRules,
  calculatedStatToFilter,
} from "@/web/price-check/filters/create-stat-filters";
import type {
  FilterTag,
  StatFilter,
} from "@/web/price-check/filters/interfaces";
import { applyAnointmentRules } from "@/web/price-check/filters/pseudo/anointments";

const DEFENCES = [
  QUALITY_STATS.ARMOUR,
  QUALITY_STATS.EVASION,
  QUALITY_STATS.ENERGY_SHIELD,
  QUALITY_STATS.WARD,
];
/** Speed and critical chance are not here: they have rows of their own among the totals. */
const COUNTED_STATS = new Set<string>([
  ...[QUALITY_STATS.PHYSICAL_DAMAGE, ...DEFENCES].flatMap((part) => [
    ...part.incr,
    ...part.flat,
  ]),
  "Adds # to # Lightning Damage",
  "Adds # to # Cold Damage",
  "Adds # to # Fire Damage",
]);

const JEWEL_SOCKET =
  "Destroys all Augment Sockets on the item to create a Jewel Socket";

/**
 * The stats written on the item, all of them picked, each asking for at least about what this item has.
 * Equal affixes are one row with their sum, as the trade site counts them.
 * Runes and anointments are listed as hidden: whoever buys the item can swap them.
 */
export function createRealStats(
  item: ParsedItem,
  opts: { searchStatRange: number },
): StatFilter[] {
  const filters = item.statsByType
    .filter((calc) => calc.type !== ModifierType.Veiled)
    .flatMap((calc) => {
      const toFilter = (part: StatCalculated) =>
        calculatedStatToFilter(part, opts.searchStatRange, item, false);
      const parts = bySource(calc);
      if (!calc.stat.trade.ids[ModifierType.Explicit] || !isAffix(calc)) {
        return parts.map(toFilter);
      }
      const filter = toFilter({ ...calc, type: ModifierType.Explicit });
      const special = parts.filter((p) => p.type !== ModifierType.Explicit);
      if (special.length) {
        filter.bySource = special.map((part) => {
          const { tradeId, roll } = toFilter(part);
          return { tradeId: tradeId[0], roll };
        });
      }
      if (parts.length === 1 && special.length) {
        filter.tag = parts[0].type as unknown as FilterTag;
      }
      return filter;
    })
    .map((filter) => {
      if (isAugment(filter) && filter.statRef !== JEWEL_SOCKET) {
        filter.hidden = "filters.hide_changeable";
      }
      filter.editorAdded = addedInEditor(filter, item);
      return filter;
    });

  if (
    item.category === ItemCategory.Amulet ||
    item.category === ItemCategory.Ring
  ) {
    applyAnointmentRules(filters, item);
  }
  for (const filter of filters) {
    if (filter.hidden) filter.disabled = true;
  }
  if (
    item.category === ItemCategory.Crossbow &&
    item.rarity !== ItemRarity.Unique
  ) {
    applyCrossbowRules(
      { item, filters },
      item.info.refName === "Trarthan Cannon",
      false,
    );
  }
  return filters;
}

const isAffix = (calc: StatCalculated) => EXPLICIT_MOD_TYPES.has(calc.type);

export function isAugment({ sources }: StatFilter) {
  return (
    sources.length > 0 &&
    sources.every((s) => INTERNAL_AUGMENT_TYPES.has(s.modifier.info.type))
  );
}

/**
 * The parser adds up equal affixes, whatever their source, and so does the trade site under
 * "explicit": 127% rolled and 43% desecrated are found by asking for 170%. Its other searches
 * (fractured, desecrated, crafted) only see their own part.
 */
function bySource(calc: StatCalculated): StatCalculated[] {
  const { ids } = calc.stat.trade;
  if (!isAffix(calc)) return [calc];

  const parts = new Map<ModifierType, StatCalculated["sources"]>();
  for (const source of calc.sources) {
    const own = source.modifier.info.type;
    const type = ids[own] ? own : ModifierType.Explicit;
    parts.set(type, [...(parts.get(type) ?? []), source]);
  }
  return [...parts]
    .filter(([type]) => ids[type])
    .map(([type, sources]) => ({ ...calc, type, sources }));
}

/** The rune or catalyst that the item editor put on the item to try it out. */
function addedInEditor(filter: StatFilter, item: ParsedItem) {
  const augment = filter.sources.find((s) => s.stat.fromAddedAugment);
  if (augment) return augment.stat.fromAddedAugment;
  if (!filter.sources.some((s) => s.modifier.info.addedIncr)) return undefined;
  const catalysts =
    item.category === ItemCategory.Jewel
      ? CATALYST_TYPES.Refined
      : CATALYST_TYPES.Normal;
  return catalysts.find((c) => c.tags[1] === item.qualityType);
}

export function hasSources(stats: StatFilter[]) {
  return stats.some((stat) => stat.bySource);
}

/** Damage and defence affixes, which the totals count in and would otherwise leave out of sight. */
export function createCountedStats(
  item: ParsedItem,
  opts: { searchStatRange: number },
): StatFilter[] {
  return createRealStats(item, opts)
    .filter((stat) => !stat.hidden && COUNTED_STATS.has(stat.statRef))
    .filter((stat) =>
      stat.sources.every(({ modifier }) => isOwnAffix(modifier)),
    )
    .map((stat) => ({ ...stat, bySource: undefined, disabled: true }));
}
const isOwnAffix = (modifier: ParsedModifier) =>
  EXPLICIT_MOD_TYPES.has(modifier.info.type);

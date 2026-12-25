import { CATALYST_TYPES } from "@/assets/data";
import { ItemCategory, ItemRarity, type ParsedItem } from "@/parser";
import {
  EXPLICIT_MOD_TYPES,
  INTERNAL_AUGMENT_TYPES,
  ModifierType,
  type StatCalculated,
} from "@/parser/modifiers";
import {
  applyCrossbowRules,
  calculatedStatToFilter,
} from "@/web/price-check/filters/create-stat-filters";
import type { StatFilter } from "@/web/price-check/filters/interfaces";
import { applyAnointmentRules } from "@/web/price-check/filters/pseudo/anointments";

/** Where the affixes of an item can come from. The trade site has a separate search for each. */
const AFFIX_SOURCES = [
  ModifierType.Explicit,
  ModifierType.Fractured,
  ModifierType.Desecrated,
  ModifierType.Crafted,
];

const JEWEL_SOCKET =
  "Destroys all Augment Sockets on the item to create a Jewel Socket";

/**
 * The stats written on the item, all of them picked, each asking for at least about what this item has.
 * Runes and anointments are listed as hidden: whoever buys the item can swap them.
 */
export function createRealStats(
  item: ParsedItem,
  opts: { searchStatRange: number },
): StatFilter[] {
  const filters = item.statsByType
    .filter((calc) => calc.type !== ModifierType.Veiled)
    .flatMap(bySource)
    .map((calc) => {
      const filter = calculatedStatToFilter(
        calc,
        opts.searchStatRange,
        item,
        false,
      );
      if (
        INTERNAL_AUGMENT_TYPES.has(calc.type) &&
        filter.statRef !== JEWEL_SOCKET
      ) {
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

/**
 * The parser adds up equal affixes, whatever their source. A search for one source only sees its own
 * part, so asking it for the sum would not even find this item.
 */
function bySource(calc: StatCalculated): StatCalculated[] {
  const { ids } = calc.stat.trade;
  const searchable = (type: ModifierType) =>
    ids[type] ? type : ModifierType.Explicit;
  if (!EXPLICIT_MOD_TYPES.has(calc.type)) return [calc];

  const parts = new Map<ModifierType, StatCalculated["sources"]>();
  for (const source of calc.sources) {
    const type = searchable(source.modifier.info.type);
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

/**
 * Trade ids that find this stat wherever it came from. `lean` leaves out those the trade site is
 * thought to count as explicit anyway, for when it turns the full search down as too complex.
 */
export function anySourceIds(stat: StatFilter, lean = false): string[] {
  const own = stat.tradeId;
  const ids = stat.sources[0]?.stat.stat.trade.ids;
  if (!ids || stat.option || !own.some((id) => isStatId(id))) return own;
  const sources = lean ? [ModifierType.Explicit] : AFFIX_SOURCES;
  return [...new Set([...own, ...sources.flatMap((type) => ids[type] ?? [])])];
}

/** Totals, weapon damage and granted skills have searches of their own. */
function isStatId(id: string) {
  return id.includes(".stat_");
}

export function hasSources(stats: StatFilter[]) {
  return stats.some((stat) => anySourceIds(stat).length > stat.tradeId.length);
}

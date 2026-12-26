import { type ParsedItem } from "@/parser";
import { QUALITY_STATS } from "@/parser/calc-q20";
import {
  EXPLICIT_MOD_TYPES,
  INTERNAL_AUGMENT_TYPES,
  ModifierType,
} from "@/parser/modifiers";
import { calculatedStatToFilter } from "@/web/price-check/filters/create-stat-filters";
import {
  FilterTag,
  type FilterPreset,
  type StatFilter,
} from "@/web/price-check/filters/interfaces";

const { PHYSICAL_DAMAGE, ARMOUR, EVASION, ENERGY_SHIELD, WARD } = QUALITY_STATS;

/** Speed and critical chance are not here: they have rows of their own among the totals. */
const COUNTED_STATS = new Set<string>([
  ...[PHYSICAL_DAMAGE, ARMOUR, EVASION, ENERGY_SHIELD, WARD].flatMap((part) => [
    ...part.incr,
    ...part.flat,
  ]),
  "Adds # to # Lightning Damage",
  "Adds # to # Cold Damage",
  "Adds # to # Fire Damage",
]);

/**
 * Makes the totals easier to follow without changing what Exiled Exchange 2 searches for: lists the
 * damage and defence affixes they are made of, unticked, and puts unticked runes under "Hidden".
 */
export function explainTotals(
  { stats }: FilterPreset,
  item: ParsedItem,
  opts: { searchStatRange: number },
) {
  for (const stat of stats) {
    if (stat.disabled && isAugment(stat)) {
      stat.hidden ??= "filters.hide_changeable";
    }
  }
  const lastTotal = stats.findLastIndex((s) => s.tag === FilterTag.Property);
  if (lastTotal !== -1) {
    stats.splice(lastTotal + 1, 0, ...countedStats(item, opts));
  }
}

const isAugment = ({ sources }: StatFilter) =>
  sources.length > 0 &&
  sources.every((s) => INTERNAL_AUGMENT_TYPES.has(s.modifier.info.type));

function countedStats(item: ParsedItem, opts: { searchStatRange: number }) {
  return item.statsByType
    .filter(
      ({ stat, sources }) =>
        COUNTED_STATS.has(stat.ref) &&
        stat.trade.ids[ModifierType.Explicit] &&
        sources.every((s) => EXPLICIT_MOD_TYPES.has(s.modifier.info.type)),
    )
    .map((calc) => ({
      // The trade site adds up equal affixes under "explicit", whatever their source.
      ...calculatedStatToFilter(
        { ...calc, type: ModifierType.Explicit },
        opts.searchStatRange,
        item,
        false,
      ),
      disabled: true,
    }));
}

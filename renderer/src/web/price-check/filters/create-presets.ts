import {
  createFilters,
  CreateOptions as CreateFiltersOptions,
} from "./create-item-filters";
import {
  createExactStatFilters,
  initUiModFilters,
} from "./create-stat-filters";
import { sumStatsByModType } from "@/parser/modifiers";
import { ItemCategory, ItemRarity, ParsedItem } from "@/parser";
import { FilterTag, type FilterPreset } from "./interfaces";
import { createUniquePresets, PRESET_UNIQUES } from "./create-unique-filters";
import {
  createCountedStats,
  createRealStats,
  hasSources,
  isAugment,
} from "@/web/runeglass/stats/real-stats";

const ROMAN_NUMERALS = ["I", "II", "III", "IV", "V"];

type CreatePresetsOptions = Omit<CreateFiltersOptions, "exact"> & {
  searchStatRange: number;
  defaultAllSelected: boolean;
  anySource?: boolean;
  realStats?: boolean;
};

export function createPresets(
  item: ParsedItem,
  opts: CreatePresetsOptions,
): { presets: FilterPreset[]; active: string } {
  // logbooks aren't real anymore
  if (item.info.refName === "logbook here") {
    return {
      active: ROMAN_NUMERALS[0],
      presets: item.logbookAreaMods!.map<FilterPreset>((area, idx) => ({
        id: ROMAN_NUMERALS[idx],
        filters: createFilters(item, { ...opts, exact: true }),
        stats: createExactStatFilters(item, sumStatsByModType(area), opts),
      })),
    };
  }

  if (
    item.isUnidentified ||
    item.rarity === ItemRarity.Normal ||
    (!item.info.craftable && item.rarity !== ItemRarity.Unique) ||
    ((item.category === ItemCategory.Flask ||
      item.category === ItemCategory.Relic ||
      item.category === ItemCategory.SanctumRelic ||
      item.category === ItemCategory.Tincture ||
      item.category === ItemCategory.Map ||
      item.category === ItemCategory.MemoryLine ||
      item.category === ItemCategory.Invitation ||
      item.category === ItemCategory.HeistContract ||
      item.category === ItemCategory.HeistBlueprint ||
      item.category === ItemCategory.Sentinel ||
      item.category === ItemCategory.Tablet ||
      item.category === ItemCategory.Wombgift ||
      item.category === ItemCategory.AssassinCoin) &&
      item.rarity !== ItemRarity.Unique) ||
    (item.category === ItemCategory.Currency && item.trials?.numberOfTrials)
  ) {
    return {
      active: "filters.preset_exact",
      presets: [
        {
          id: "filters.preset_exact",
          filters: createFilters(item, { ...opts, exact: true }),
          stats: createExactStatFilters(item, item.statsByType, {
            ...opts,
            defaultAllSelected: true,
          }),
        },
      ],
    };
  }

  if (PRESET_UNIQUES.has(item.info.refName)) {
    return createUniquePresets(item, opts);
  }

  // TODO: pseudo change here
  const pseudoPreset: FilterPreset = {
    id: "filters.preset_pseudo",
    filters: createFilters(item, { ...opts, exact: false }),
    stats: initUiModFilters(item, opts),
  };

  // Apply augments if we should
  // if (
  //   (item.rarity === ItemRarity.Magic || item.rarity === ItemRarity.Rare) &&
  //   pseudoPreset.filters.itemEditorSelection &&
  //   !pseudoPreset.filters.itemEditorSelection.disabled &&
  //   opts.autoFillEmptyAugmentSockets
  // ) {
  //   handleApplyItemEdits(
  //     pseudoPreset.stats,
  //     item,
  //     pseudoPreset.filters.tempAugmentStorage ?? [],
  //     opts.autoFillEmptyAugmentSockets ?? "None",
  //   );
  // }

  const realPreset: FilterPreset = {
    id: "filters.preset_base_item",
    filters: createFilters(item, {
      ...opts,
      exact: item.rarity !== ItemRarity.Unique,
    }),
    stats: createRealStats(item, opts),
  };
  // Its stats already say what the item is worth, whatever level it dropped at.
  if (
    item.rarity === ItemRarity.Rare &&
    realPreset.filters.itemLevel &&
    !item.isVeiled
  ) {
    realPreset.filters.itemLevel.disabled = true;
  }
  // Without a special stat it still decides whether fractured items count.
  if (hasSources(realPreset.stats) || realPreset.filters.fractured) {
    realPreset.filters.anySource = { disabled: opts.anySource === false };
  }

  // Currency, gems and the like have no stats to pick.
  if (!realPreset.stats.length) {
    return { active: pseudoPreset.id, presets: [pseudoPreset] };
  }
  if (!pseudoPreset.stats.length) {
    return { active: realPreset.id, presets: [realPreset] };
  }
  for (const stat of pseudoPreset.stats) {
    if (stat.disabled && isAugment(stat)) {
      stat.hidden ??= "filters.hide_changeable";
    }
  }
  if (item.rarity !== ItemRarity.Unique) {
    const totals = pseudoPreset.stats.findLastIndex(
      (stat) => stat.tag === FilterTag.Property,
    );
    if (totals !== -1) {
      pseudoPreset.stats.splice(
        totals + 1,
        0,
        ...createCountedStats(item, opts),
      );
    }
  }
  return {
    active: opts.realStats ? realPreset.id : pseudoPreset.id,
    presets: [pseudoPreset, realPreset],
  };
}

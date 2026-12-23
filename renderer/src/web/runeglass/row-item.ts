import { ITEM_BY_REF } from "@/assets/data";
import { ItemCategory, type ParsedItem } from "@/parser";
import { createVirtualItem } from "@/parser/ParsedItem";
import { uniqueArt } from "./icons";
import { estimateUnique } from "./pricing";
import type { PointedRow } from "./row";
import type { MarketSnapshot } from "./types";

export interface RewardUnique {
  name: string;
  value: number;
  icon?: string;
}

/** A reward that is not one certain item, so there is nothing to search the trade site for. */
export interface OpenReward {
  name: string;
  /** For an item so new that only the market knows it: divines for one, and how many. */
  known?: { each: number; count: number };
  /** For a random unique: what one is usually worth, and the best it could be. */
  typical?: RewardUnique;
  best?: RewardUnique;
}

/** The item a row stands for, with the same kinds the game gives a copied item. */
export function rowItem({ reward, level }: PointedRow): ParsedItem | null {
  if (reward.kind === "item") {
    const info = ITEM_BY_REF("ITEM", reward.name)?.[0];
    if (!info) return null;
    const count = reward.quantity ?? 1;
    return createVirtualItem({
      info,
      category: info.tradeTag
        ? ItemCategory.Currency
        : info.craftable?.category,
      stackSize: { value: count, max: count },
    });
  }
  if (reward.kind === "unpriced") {
    const info = ITEM_BY_REF("GEM", reward.name)?.[0];
    if (!info) return null;
    return createVirtualItem({
      info,
      category: ItemCategory.Gem,
      ...(level && { gemLevel: level }),
    });
  }
  return null;
}

export function openReward(
  { reward }: PointedRow,
  market: MarketSnapshot | null,
): OpenReward {
  if (reward.kind === "unique") {
    const name = `Unique ${reward.group}`;
    const estimate = market && estimateUnique(reward.group, market.uniques);
    if (!estimate) return { name };
    const withArt = (unique: RewardUnique) => ({
      ...unique,
      icon: uniqueArt(unique),
    });
    return {
      name,
      typical: withArt(estimate.typical),
      ...(estimate.best && { best: withArt(estimate.best) }),
    };
  }
  if (reward.kind === "unknown") return { name: reward.text };
  const each =
    reward.kind === "item" && market && Object.hasOwn(market.prices, reward.name)
      ? market.prices[reward.name]
      : undefined;
  return {
    name: reward.name,
    ...(each &&
      reward.kind === "item" && {
        known: { each, count: reward.quantity ?? 1 },
      }),
  };
}

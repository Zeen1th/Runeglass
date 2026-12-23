import { displayRounding } from "@/web/background/Prices";
import { UNIQUE_GROUPS } from "./match";
import type {
  MarketSnapshot,
  PricedReward,
  Reward,
  UniqueListing,
  UniquePrice,
} from "./types";

/** Fewer listings than this and one hopeful seller sets the price. */
const MIN_LISTINGS_FOR_BEST = 10;

/**
 * What a random unique of this kind is worth. The game does not publish which uniques a reward can
 * give, so this looks at every one on the market: `typical` is the middle value with each unique
 * counted by how many are listed, `best` the dearest one that is really being traded.
 */
export function estimateUnique(
  group: string,
  listings: UniqueListing[],
): { typical: UniquePrice; best: UniquePrice | null } | null {
  const category = Object.hasOwn(UNIQUE_GROUPS, group)
    ? UNIQUE_GROUPS[group]
    : undefined;
  if (!category) return null;

  const cheapest = new Map<string, UniqueListing>();
  for (const entry of listings) {
    if (entry.corrupted || !category.test(entry.category)) continue;
    const known = cheapest.get(entry.name);
    if (!known || entry.value < known.value) cheapest.set(entry.name, entry);
  }
  const uniques = [...cheapest.values()].sort((a, b) => a.value - b.value);
  if (!uniques.length) return null;

  const total = uniques.reduce((sum, u) => sum + u.listings, 0);
  let counted = 0;
  const middle =
    uniques.find((u) => (counted += u.listings) >= total / 2) ?? uniques[0];
  const best = uniques
    .filter((u) => u.listings >= MIN_LISTINGS_FOR_BEST)
    .at(-1);
  const pick = ({ name, value, icon }: UniqueListing) => ({
    name,
    value,
    icon,
  });
  return { typical: pick(middle), best: best ? pick(best) : null };
}

export function priceReward(
  reward: Reward,
  market: MarketSnapshot,
): PricedReward {
  switch (reward.kind) {
    case "unknown":
      return { state: "unreadable" };
    case "unpriced":
      return { state: "no-price" };
    case "unique": {
      const estimate = estimateUnique(reward.group, market.uniques);
      return estimate
        ? { state: "estimate", ...estimate.typical, best: estimate.best }
        : { state: "no-price" };
    }
    case "item": {
      if (reward.quantity === null) return { state: "unreadable" };
      if (!Object.hasOwn(market.prices, reward.name))
        return { state: "no-price" };
      return {
        state: "exact",
        name: reward.name,
        value: market.prices[reward.name] * reward.quantity,
      };
    }
  }
}

/** Index of the reward with the highest typical value, once there are two to compare. */
export function rankBest(rows: PricedReward[]): number | null {
  const priced = rows.flatMap((row, index) =>
    "value" in row ? [{ index, value: row.value }] : [],
  );
  if (priced.length < 2) return null;
  return priced.reduce((best, row) => (row.value > best.value ? row : best))
    .index;
}

export interface DisplayValue {
  amount: string;
  currency: "exalted" | "chaos" | "div";
}

/** Same rule as EE2's own price checks: the chosen currency up to about one divine. */
export function formatValue(
  divines: number,
  market: Pick<MarketSnapshot, "exaltedPerDivine" | "chaosPerDivine">,
  currency: "exalted" | "chaos",
): DisplayValue {
  if (divines > 0.94) {
    return {
      amount: divines < 1.06 ? "1" : displayRounding(divines),
      currency: "div",
    };
  }
  const rate =
    currency === "chaos" ? market.chaosPerDivine : market.exaltedPerDivine;
  const value = divines * rate;
  return {
    amount: value > 0 && value < 0.05 ? "<0.1" : displayRounding(value),
    currency,
  };
}

/** One piece of a stack, exact enough to multiply back to the price of the stack. */
export function formatEach(
  divines: number,
  market: Pick<MarketSnapshot, "exaltedPerDivine" | "chaosPerDivine">,
  currency: "exalted" | "chaos",
): DisplayValue {
  const shown = formatValue(divines, market, currency);
  if (shown.currency === "div" && divines < 10) return shown;
  const value =
    shown.currency === "div"
      ? divines
      : divines *
        (currency === "chaos"
          ? market.chaosPerDivine
          : market.exaltedPerDivine);
  if (value > 0 && value < 0.005) return { ...shown, amount: "<0.01" };
  if (value < 1) return { ...shown, amount: String(Number(value.toFixed(2))) };
  return value >= 10 && value < 100
    ? { ...shown, amount: String(Number(value.toFixed(1))) }
    : shown;
}

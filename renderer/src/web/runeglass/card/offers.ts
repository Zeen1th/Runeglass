/** One listing, with its price as the seller wrote it and in divines. */
export interface Offer {
  divines: number;
  amount?: number;
  /** trade site tag, such as `exalted` */
  currency?: string;
}

/** What a trade search has found so far. */
export interface OfferList {
  offers: Offer[];
  total: number;
  /** One offer is for one item, not for the whole stack. */
  perItem: boolean;
  /** Picture of the first one found. */
  icon?: string;
}

export type Summary =
  | {
      state: "priced";
      each: number;
      total: number;
      estimate: boolean;
      /** Too few offers to lean on. */
      few: boolean;
    }
  | { state: "loading" | "none" | "choose-stats" | "changed" };

const SAMPLE = 10;
const ENOUGH = 3;

/** The middle of the ten cheapest offers, so a bait price at the bottom cannot set it. */
export function estimateOffers(
  offers: Offer[],
): { value: number; few: boolean } | null {
  const cheapest = offers
    .map((offer) => offer.divines)
    .sort((a, b) => a - b)
    .slice(0, SAMPLE);
  if (!cheapest.length) return null;
  const middle = cheapest.length >> 1;
  const value =
    cheapest.length % 2
      ? cheapest[middle]
      : (cheapest[middle - 1] + cheapest[middle]) / 2;
  return { value, few: cheapest.length < ENOUGH };
}

export function summarize(input: {
  /** divines for one, when the item has a market price */
  market: number | null;
  offers: Offer[] | null;
  count: number;
  searching: boolean;
  needsStats: boolean;
  /** The player changed the filters, so only a new search can answer. */
  edited: boolean;
  pricesLoading: boolean;
}): Summary {
  const { market, offers, count, edited } = input;
  const priced = (each: number, estimate: boolean, few: boolean): Summary => ({
    state: "priced",
    each,
    total: each * count,
    estimate,
    few,
  });

  if (market !== null && !edited) return priced(market, false, false);
  if (offers) {
    const found = estimateOffers(offers);
    return found ? priced(found.value, true, found.few) : { state: "none" };
  }
  if (input.searching) return { state: "loading" };
  if (input.needsStats) return { state: "choose-stats" };
  if (edited) return { state: "changed" };
  return { state: input.pricesLoading ? "loading" : "changed" };
}

/** Seconds until the trade site takes another search, when that is why one failed. */
export function waitTime(error: string | null): number | null {
  const match = error?.match(/^Retry after (\d+) seconds$/);
  return match ? Number(match[1]) : null;
}

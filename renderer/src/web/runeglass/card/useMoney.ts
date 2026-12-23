import { computed } from "vue";
import { usePoeninja } from "@/web/background/Prices";
import { getCurrencyDetailsId } from "@/web/price-check/trends/getDetailsId";
import { formatEach, formatValue, type DisplayValue } from "../pricing";
import type { Offer } from "./offers";

const SHOWN_AS_WRITTEN: Record<string, DisplayValue["currency"]> = {
  divine: "div",
  exalted: "exalted",
  chaos: "chaos",
};

/** Turns divines into what the player reads, in the currency chosen in the settings. */
export function useMoney() {
  const { xchgRate, xchgRateCurrency, findPriceByQuery } = usePoeninja();

  const currency = computed(() =>
    xchgRateCurrency.value?.id === "chaos" ? "chaos" : "exalted",
  );
  const rates = computed(() => ({
    exaltedPerDivine: xchgRate.value ?? 0,
    chaosPerDivine: xchgRate.value ?? 0,
  }));

  /** Value of one piece of trade site currency in divines, if it is known. */
  function toDivines(amount: number, tradeTag: string): number | null {
    if (tradeTag === "divine") return amount;
    if (tradeTag === currency.value && xchgRate.value) {
      return amount / xchgRate.value;
    }
    const price = findPriceByQuery(getCurrencyDetailsId(tradeTag));
    return price ? amount * price.primaryValue : null;
  }

  return {
    rate: xchgRate,
    currency,
    toDivines,
    show: (divines: number) =>
      formatValue(divines, rates.value, currency.value),
    showEach: (divines: number) =>
      formatEach(divines, rates.value, currency.value),
    /** An offer the way its seller wrote it, unless that is a currency nobody counts in. */
    showOffer(offer: Offer): DisplayValue {
      const written = offer.currency && SHOWN_AS_WRITTEN[offer.currency];
      return written && offer.amount !== undefined
        ? { amount: String(Number(offer.amount.toFixed(2))), currency: written }
        : formatValue(offer.divines, rates.value, currency.value);
    },
  };
}

<template>
  <div :class="[$style.label, best && $style.best]">
    <template v-if="value">
      <span :class="$style.art"
        ><item-art v-if="art" :key="art" :src="art"
      /></span>
      <span :class="$style.amount"
        ><i
          v-if="best"
          class="fas fa-star"
          :class="$style.star"
          :title="t('panel_prices.best')"
        ></i
        ><span v-if="priced.state === 'estimate'" :class="$style.about">~</span
        >{{ value.amount }}</span
      >
      <img
        :class="$style.currency"
        :src="CURRENCY_ICON[value.currency]"
        :alt="value.currency"
      />
      <span v-if="upTo" :class="$style.upTo"
        >{{ t("panel_prices.up_to")
        }}<span :class="$style.art"
          ><item-art v-if="bestArt" :key="bestArt" :src="bestArt" /></span
        >{{ upTo.amount
        }}<img
          :class="$style.currency"
          :src="CURRENCY_ICON[upTo.currency]"
          :alt="upTo.currency"
      /></span>
    </template>
    <span v-else :class="[$style.amount, $style.none]">{{
      priced.state === "unreadable" ? "?" : "—"
    }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { CURRENCY_ICON, findIcon, uniqueArt } from "./icons";
import ItemArt from "./ItemArt.vue";
import { formatValue } from "./pricing";
import type { MarketSnapshot, PricedReward } from "./types";

const props = defineProps<{
  priced: PricedReward;
  best?: boolean;
  market: Pick<MarketSnapshot, "exaltedPerDivine" | "chaosPerDivine">;
  currency: "exalted" | "chaos";
}>();
const { t } = useI18n();

const value = computed(() =>
  "value" in props.priced
    ? formatValue(props.priced.value, props.market, props.currency)
    : undefined,
);
const upTo = computed(() => {
  const { priced } = props;
  if (priced.state !== "estimate" || priced.best === null) return undefined;
  if (priced.best.value <= priced.value) return undefined;
  return formatValue(priced.best.value, props.market, props.currency);
});

const art = computed(() => {
  const { priced } = props;
  if (!("value" in priced)) return undefined;
  return priced.state === "estimate"
    ? uniqueArt(priced)
    : findIcon(priced.name);
});
const bestArt = computed(() =>
  props.priced.state === "estimate" && props.priced.best
    ? uniqueArt(props.priced.best)
    : undefined,
);
</script>

<style lang="postcss" module>
.label {
  --ink: #17120c;
  --paper: #f3e9d6;
  --paper-dim: #c4b496;
  --gold: #e6bd5c;

  display: flex;
  align-items: center;
  height: 1.75em;
  padding: 0 0.55em 0 0.35em;
  font-family: Fontin, FrizQuadrataC, serif;
  line-height: 1;
  white-space: nowrap;
  color: var(--paper);
  background: rgb(23 18 12 / 0.94);
  border: 1px solid rgb(196 180 150 / 0.35);
  border-radius: 2px;
  box-shadow: 0 2px 6px rgb(0 0 0 / 0.45);
}

.art {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 1.9em;
  height: 1.6em;
}

.amount {
  min-width: 2.6em;
  text-align: right;
}

.currency {
  display: inline-block;
  flex: none;
  width: 1.3em;
  /* A percentage limit would not count towards the label's own width. */
  max-width: none;
  height: 1.3em;
  margin-left: 0.2em;
  object-fit: contain;
  vertical-align: middle;
}

.about {
  margin-right: 0.08em;
  color: var(--paper-dim);
}

.upTo {
  display: inline-flex;
  align-items: center;
  margin-left: 0.7em;
  font-size: 0.82em;
  color: var(--paper-dim);
}

.upTo .art {
  width: 2.2em;
  height: 1.9em;
  margin: 0 0.25em 0 0.35em;
}

.none {
  color: var(--paper-dim);
}

.best {
  font-weight: bold;
  color: var(--ink);
  background: var(--gold);
  border-color: #fff0c2;

  .about,
  .upTo {
    color: #4d3a12;
  }
}

.star {
  margin-right: 0.35em;
  font-size: 0.72em;
  vertical-align: 0.08em;
}
</style>

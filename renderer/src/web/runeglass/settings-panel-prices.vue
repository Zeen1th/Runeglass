<template>
  <div class="flex max-w-md flex-col gap-6 p-2">
    <div class="flex flex-col gap-2">
      <HotkeysGeneric :hotkeys="hotkeys" />
      <p class="leading-snug text-gray-500">{{ t("panel_prices.how") }}</p>
    </div>
    <div>
      <h3 class="mb-2">{{ t("panel_prices.legend") }}</h3>
      <dl class="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2">
        <template v-for="example of examples" :key="example.text">
          <dt class="justify-self-end">
            <price-label
              :priced="example.priced"
              :best="example.best"
              :market="RATES"
              currency="exalted"
            />
          </dt>
          <dd class="leading-snug text-gray-400">{{ t(example.text) }}</dd>
        </template>
      </dl>
    </div>
  </div>
</template>

<script lang="ts">
export default {
  name: "panel_prices.name",
};
</script>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import HotkeysGeneric, { HotkeySchema } from "../settings/HotkeysGeneric.vue";
import {
  _configModelValue,
  configProp,
  findWidget,
} from "../settings/utils.js";
import PriceLabel from "./PriceLabel.vue";
import type { PricedReward } from "./types";
import { PANEL_PRICES, type PanelPricesWidget } from "./widget";

const props = defineProps(configProp());
const { t } = useI18n();

/** Round numbers for the examples only. */
const RATES = { exaltedPerDivine: 300, chaosPerDivine: 30 };
const examples: Array<{ text: string; priced: PricedReward; best?: boolean }> = [
  {
    text: "panel_prices.legend_best",
    priced: {
      state: "exact",
      name: "The Greatwolf's Rune of Willpower",
      value: 8 / 300,
    },
    best: true,
  },
  {
    text: "panel_prices.legend_estimate",
    priced: {
      state: "estimate",
      name: "Splinterheart",
      value: 1 / 300,
      best: { name: "Skysliver", value: 40 / 300 },
    },
  },
  { text: "panel_prices.legend_none", priced: { state: "no-price" } },
  { text: "panel_prices.legend_unreadable", priced: { state: "unreadable" } },
];

const hotkeys = computed<HotkeySchema[]>(() => {
  const widget = findWidget<PanelPricesWidget>(PANEL_PRICES, props.config)!;
  return [
    {
      translationKey: "panel_prices.key",
      config: _configModelValue(widget, "hotkey"),
    },
  ];
});
</script>

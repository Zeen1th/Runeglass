<template>
  <div :class="$style.layer">
    <div
      v-if="view.kind === 'prices'"
      :key="shownAt"
      :class="[$style.column, onLeft && $style.onLeft]"
      :style="columnStyle"
    >
      <price-label
        v-for="(row, i) in view.rows"
        :key="i"
        :class="$style.row"
        :style="{ top: `${row.top * 100}%` }"
        :priced="row.priced"
        :best="i === view.best"
        :market="view.market"
        :currency="currency"
      />
      <div v-if="age" :class="[$style.row, $style.age]" :style="ageStyle">
        {{ t("panel_prices.age", [age]) }}
      </div>
    </div>
    <div
      v-else-if="view.kind === 'message'"
      :class="$style.message"
      role="status"
    >
      {{ t(`panel_prices.message.${view.message}`, [config.hotkey ?? ""]) }}
    </div>
  </div>
</template>

<script lang="ts">
import type { WidgetSpec } from "@/web/overlay/interfaces";
import { createPanelPricesWidget, PANEL_PRICES } from "./widget";

export default {
  widget: {
    type: PANEL_PRICES,
    instances: "single",
    initInstance: createPanelPricesWidget,
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { GEM_NS_NAMES, ITEM_NS_NAMES } from "@/assets/data";
import { Host } from "@/web/background/IPC";
import { usePoeninja } from "@/web/background/Prices";
import type { WidgetManager } from "@/web/overlay/interfaces";
import { uniqueArt } from "./icons";
import { createCatalog, UNIQUE_GROUPS, type Catalog } from "./match";
import { estimateUnique } from "./pricing";
import PriceLabel from "./PriceLabel.vue";
import { createScan } from "./scan";
import type { MarketSnapshot } from "./types";
import { useMarket } from "./useMarket";
import type { PanelPricesWidget } from "./widget";

/** Pictures of the uniques that random unique rewards are shown with. */
function labelArt(market: MarketSnapshot): Set<string> {
  const art = new Set<string>();
  for (const group of Object.keys(UNIQUE_GROUPS)) {
    const estimate = estimateUnique(group, market.uniques);
    for (const unique of [estimate?.typical, estimate?.best]) {
      const src = unique && uniqueArt(unique);
      if (src) art.add(src);
    }
  }
  return art;
}

const MINUTE = 60_000;
const STALE_AFTER = 2 * 60 * MINUTE;
/** Room a label with a long "up to" part needs, in label font sizes. */
const LABEL_WIDTH = 17;

const props = defineProps<{ config: PanelPricesWidget }>();
const wm = inject<WidgetManager>("wm")!;
const { t } = useI18n();
const { market, touch } = useMarket();
watch(market, (fresh) => {
  // Fetched ahead, so the labels do not appear with empty places in them.
  if (fresh) for (const src of labelArt(fresh)) new Image().src = src;
});
const { xchgRateCurrency } = usePoeninja();

const currency = computed(() =>
  xchgRateCurrency.value?.id === "chaos" ? "chaos" : "exalted",
);

let catalog: Catalog | undefined;
let catalogMarket: unknown;
function currentCatalog() {
  // The market can list new items before the app's own data knows them.
  if (!catalog || catalogMarket !== market.value) {
    catalogMarket = market.value;
    catalog = createCatalog({
      items: [...ITEM_NS_NAMES(), ...Object.keys(market.value?.prices ?? {})],
      gems: GEM_NS_NAMES(),
    });
  }
  return catalog;
}

const { view, trigger, dismiss, onLines, onError } = createScan({
  capture(scanId) {
    Host.sendEvent({ name: "CLIENT->MAIN::panel-capture", payload: { scanId } });
  },
  reread(scanId, rect, scale) {
    Host.sendEvent({
      name: "CLIENT->MAIN::panel-reread",
      payload: { scanId, rect, scale },
    });
  },
  watch(active) {
    Host.sendEvent({ name: "CLIENT->MAIN::panel-watch", payload: { active } });
  },
  catalog: currentCatalog,
  market: () => market.value,
});

const listeners = [
  Host.onEvent("MAIN->CLIENT::widget-action", ({ target }) => {
    // The app can also be open in a browser, where the labels would match nothing.
    if (target !== "panel-scan" || !Host.isElectron) return;
    touch();
    trigger();
  }),
  Host.onEvent("MAIN->CLIENT::panel-lines", onLines),
  Host.onEvent("MAIN->CLIENT::panel-error", onError),
  Host.onEvent("MAIN->CLIENT::panel-dismiss", dismiss),
  Host.onEvent("MAIN->OVERLAY::focus-change", ({ game }) => {
    if (game) touch();
  }),
];
onUnmounted(() => {
  for (const listener of listeners) listener.abort();
});

const shownAt = shallowRef(0);
watch(view, ({ kind }) => {
  if (kind === "prices" || kind === "message") {
    shownAt.value = Date.now();
    wm.show(props.config.wmId);
  } else {
    wm.hide(props.config.wmId);
  }
});

const fontSize = computed(() =>
  view.value.kind === "prices"
    ? Math.max(12, view.value.textHeight * wm.size.value.height * 1.02)
    : 16,
);
/** The panel's width in label font sizes, measured from the end of its text. */
const PANEL_WIDTH = 27;
/** From the end of the text to just past the panel's frame. */
const margin = computed(() => fontSize.value * 1.15);
const onLeft = computed(
  () =>
    view.value.kind === "prices" &&
    (1 - view.value.right) * wm.size.value.width - margin.value <
      LABEL_WIDTH * fontSize.value,
);
const columnStyle = computed(() => {
  if (view.value.kind !== "prices") return undefined;
  const { width } = wm.size.value;
  return {
    fontSize: `${fontSize.value}px`,
    ...(onLeft.value
      ? { right: `${(1 - view.value.right) * width + fontSize.value * PANEL_WIDTH}px` }
      : { left: `${view.value.right * width + margin.value}px` }),
  };
});

const age = computed(() => {
  if (view.value.kind !== "prices") return undefined;
  const old = shownAt.value - view.value.market.fetchedAt;
  if (old < STALE_AFTER) return undefined;
  const hours = Math.floor(old / (60 * MINUTE));
  return hours < 48
    ? t("panel_prices.hours", [hours])
    : t("panel_prices.days", [Math.floor(hours / 24)]);
});
const ageStyle = computed(() => {
  if (view.value.kind !== "prices") return undefined;
  const last = view.value.rows.at(-1)!.top;
  return { top: `calc(${last * 100}% + 2.4em)` };
});
</script>

<style lang="postcss" module>
.layer {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  user-select: none;
}

.column {
  position: absolute;
  top: 0;
  height: 100%;
  animation: reveal 160ms cubic-bezier(0.16, 1, 0.3, 1);
}

.row {
  position: absolute;
  left: 0;
  transform: translateY(-50%);
}

.onLeft .row {
  right: 0;
  left: auto;
}

.age {
  padding: 0.3em 0.6em;
  font-size: 0.8em;
  line-height: 1.2;
  white-space: nowrap;
  color: #f0c987;
  background: rgb(23 18 12 / 0.94);
  border-radius: 2px;
}

.message {
  position: absolute;
  top: 14%;
  left: 50%;
  max-width: 46rem;
  padding: 0.7rem 1.1rem;
  font-family: Fontin, FrizQuadrataC, serif;
  font-size: 1.1rem;
  line-height: 1.35;
  text-align: center;
  text-wrap: balance;
  color: #f3e9d6;
  background: rgb(23 18 12 / 0.95);
  border: 1px solid rgb(196 180 150 / 0.35);
  border-radius: 3px;
  box-shadow: 0 4px 14px rgb(0 0 0 / 0.5);
  transform: translateX(-50%);
}

@keyframes reveal {
  from {
    clip-path: inset(0 100% 0 0);
  }
  to {
    clip-path: inset(0 -1em 0 0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .column {
    animation: none;
  }
}
</style>
